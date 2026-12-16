import UIKit
import WebKit
import AVFoundation
import UserNotifications

// Use UIKit's public inputAccessoryView hook only while the scene owns input.
// The scene already provides dismiss/target controls, so WebKit's extra form toolbar is redundant.
private final class SceneWebView: WKWebView {
    var sceneInputActive = false
    override var inputAccessoryView: UIView? { sceneInputActive ? nil : super.inputAccessoryView }
}

private final class WeakScriptMessageHandler: NSObject, WKScriptMessageHandler {
    weak var target: WKScriptMessageHandler?
    init(_ target: WKScriptMessageHandler) { self.target=target;super.init() }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.userContentController(controller,didReceive:message)
    }
}

final class WebViewController: UIViewController, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler, AVSpeechSynthesizerDelegate, AVAudioPlayerDelegate, UIScrollViewDelegate {
    private(set) var webView: WKWebView!
    private let speech = AVSpeechSynthesizer()
    private var audio: AVAudioPlayer?
    private var audioTask: URLSessionDataTask?
    private var voiceGeneration = 0
    private var didLoadPage = false
    private(set) var companionClosed = false
    private var pendingNotification:[AnyHashable:Any]?
    private let companionRoute: String?
    private let ephemeral:Bool
    private let suppliedStateStore:DurableStateStore?
    private lazy var statePersistence:DurableStateStore = suppliedStateStore ?? ((ephemeral || keyboardTestCharacter != nil) ? DurableStateStore(directory:FileManager.default.temporaryDirectory.appendingPathComponent("state-test-"+UUID().uuidString)) : .shared)
    private var voiceReplyID:String?
    private var seedState: [String:Any]?
    private let seedSession=UUID().uuidString
    private var onCompanionClose: (([String:Any]?) -> Void)?
    private let recording = RecordingService()
    private let speechRecognition = SpeechRecognitionService()
    private lazy var backgroundMusic:BackgroundMusicService={
        let service=BackgroundMusicService()
        service.progress={[weak self]state in self?.javascript(function:"window.__iosBgmState",value:state)}
        return service
    }()
    private lazy var media:MediaPlaybackService={
        let service=MediaPlaybackService()
        service.control={[weak self]action in self?.javascript(function:"window.__iosMediaControl",value:action)}
        service.progress={[weak self]state in self?.javascript(function:"window.__iosNativeAudio",value:state)}
        return service
    }()
    private let sceneBackgrounds = SceneBackgroundStore()
    private var sceneVoiceToken: String?
    private var sceneVoiceCharacter: String?
    private var sceneDucking = false
    private var landscapeAllowed = false
    private var statusHidden = false
    init(companionRoute: String? = nil, seed: [String:Any]? = nil, ephemeral:Bool = false, stateStore:DurableStateStore? = nil, onClose: (([String:Any]?) -> Void)? = nil) {
        self.companionRoute=companionRoute;self.seedState=seed;self.ephemeral=ephemeral;self.suppliedStateStore=stateStore;self.onCompanionClose=onClose
        super.init(nibName:nil,bundle:nil)
    }
    required init?(coder:NSCoder){fatalError("Use programmatic initialization")}
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { landscapeAllowed ? .allButUpsideDown : .portrait }
    override var prefersStatusBarHidden: Bool { statusHidden }

    private var chatInputFocused = false
    private var keyboardScreenFrame = CGRect.zero
    private weak var keyboardScreen: UIScreen?
    private var keyboardTestCharacter: String? {
        let args = ProcessInfo.processInfo.arguments
        guard let i = args.firstIndex(of: "--ui-test-character"), args.indices.contains(i + 1), ["mizuhito"].contains(args[i + 1]) else { return nil }
        return args[i + 1]
    }
    override var preferredStatusBarStyle: UIStatusBarStyle { overrideUserInterfaceStyle == .light ? .darkContent : .lightContent }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 11/255, green: 9/255, blue: 18/255, alpha: 1)
        speech.delegate = self
        let config = WKWebViewConfiguration()
        config.websiteDataStore = keyboardTestCharacter == nil && !ephemeral ? .default() : .nonPersistent()
        config.mediaTypesRequiringUserActionForPlayback = []
        config.allowsInlineMediaPlayback = true
        let controller = WKUserContentController()
        controller.add(WeakScriptMessageHandler(self), name: "emptybox")
        if companionRoute != nil {
            controller.addUserScript(WKUserScript(source:"window.__UNIFIED_COMPANION_HOST__=true;",injectionTime:.atDocumentStart,forMainFrameOnly:true))
        }
        if keyboardTestCharacter != nil {
            let testSetup = "window.__EMPTYBOX_UI_TEST__=true;window.__LEGACY_MODE__=true;window.__LEGACY_PROFILE__={onboarded:true,names:{mizuhito:'测试'},prefs:[],ai:false,route:'囚禁线'};"
            controller.addUserScript(WKUserScript(source: testSetup, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        if let url = Bundle.main.url(forResource:"durable-storage",withExtension:"js"),let source=try? String(contentsOf:url,encoding:.utf8) {
            controller.addUserScript(WKUserScript(source:"window.__EMPTYBOX_DURABLE_STORAGE__=true;"+source,injectionTime:.atDocumentStart,forMainFrameOnly:true))
        }
        if let url = Bundle.main.url(forResource: "ios-bridge", withExtension: "js"), let source = try? String(contentsOf: url, encoding: .utf8) {
            controller.addUserScript(WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        config.userContentController = controller
        if companionRoute != nil {
            if let seed=seedState,let data=try? JSONSerialization.data(withJSONObject:seed){let json=String(decoding:data,as:UTF8.self)
                controller.addUserScript(WKUserScript(source:"window.__legacySeed="+json+";window.__legacySeedSession='"+seedSession+"';",injectionTime:.atDocumentStart,forMainFrameOnly:true))
            }

        }

        webView = WKWebView(frame: .zero, configuration: config)
        webView.accessibilityIdentifier=companionRoute == nil ? "daily.web" : "companion.web"
        webView.navigationDelegate = self; webView.uiDelegate = self
        webView.isOpaque = false; webView.backgroundColor = view.backgroundColor
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.bounces = false
        webView.scrollView.delegate = self
        webView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(webView)
        NSLayoutConstraint.activate([webView.topAnchor.constraint(equalTo: view.topAnchor), webView.bottomAnchor.constraint(equalTo: view.bottomAnchor), webView.leadingAnchor.constraint(equalTo: view.leadingAnchor), webView.trailingAnchor.constraint(equalTo: view.trailingAnchor)])
        NotificationCenter.default.addObserver(self, selector: #selector(resumed), name: UIApplication.didBecomeActiveNotification, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(backgrounded), name: UIApplication.willResignActiveNotification, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(keyboardChanged(_:)), name: UIResponder.keyboardWillChangeFrameNotification, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(keyboardHidden(_:)), name: UIResponder.keyboardWillHideNotification, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(keyboardChanged(_:)), name: UIResponder.keyboardDidChangeFrameNotification, object: nil)
        loadPage()
    }

    // End the old screen's audio before another character can be opened.
    func stopCompanionPlayback() {
        companionClosed=true
        backgroundMusic.stop();recording.cancel();speechRecognition.cancel();stopVoice();media.clear()
        webView?.evaluateJavaScript("document.querySelectorAll('audio,video').forEach(m=>{m.pause();m.removeAttribute('src');m.load();});")
    }
    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
    }
    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        if companionRoute != nil && isBeingDismissed { stopCompanionPlayback() }
    }
    deinit { NotificationCenter.default.removeObserver(self) }

    private func publishAppearance(){
        let category=traitCollection.preferredContentSizeCategory
        let sizes:[UIContentSizeCategory:Double]=[.extraSmall:0.9,.small:0.95,.medium:1,.large:1,.extraLarge:1.08,.extraExtraLarge:1.16,.extraExtraExtraLarge:1.24,.accessibilityMedium:1.3,.accessibilityLarge:1.4,.accessibilityExtraLarge:1.5,.accessibilityExtraExtraLarge:1.6,.accessibilityExtraExtraExtraLarge:1.7]
        javascript(function:"window.__iosAppearance",value:["textScale":sizes[category] ?? 1])
    }
    override func traitCollectionDidChange(_ previousTraitCollection:UITraitCollection?){super.traitCollectionDidChange(previousTraitCollection);if didLoadPage{publishAppearance()}}
    private func loadPage() {
        guard let root = Bundle.main.resourceURL?.appendingPathComponent("Web", isDirectory: true), FileManager.default.fileExists(atPath: root.appendingPathComponent("index.html").path) else {
            showError("安装包中缺少 Web/index.html"); return
        }
        var page = URLComponents(url: root.appendingPathComponent("index.html"), resolvingAgainstBaseURL: false)!
        if let route=companionRoute {
            page=URLComponents(url:root.appendingPathComponent("Companion/index.html"),resolvingAgainstBaseURL:false)!
            page.fragment=route
        }
        if let cid = keyboardTestCharacter,companionRoute == nil { page.fragment = "shot=" + cid }

        webView.loadFileURL(page.url!, allowingReadAccessTo: root)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        didLoadPage = true
        publishKeyboardGeometry()
        resumed()
        publishAppearance()
        if let info=pendingNotification{pendingNotification=nil;resumeFromNotification(info)}
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        if didLoadPage { publishKeyboardGeometry() }
    }
    override func viewWillTransition(to size: CGSize, with coordinator: UIViewControllerTransitionCoordinator) {
        super.viewWillTransition(to:size,with:coordinator)
        coordinator.animate(alongsideTransition:nil) { [weak self] _ in
            self?.publishKeyboardGeometry()
        }
    }
    @objc private func keyboardChanged(_ notification: Notification) {
        keyboardScreen = notification.object as? UIScreen ?? view.window?.screen
        keyboardScreenFrame = (notification.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? NSValue)?.cgRectValue ?? .zero
        publishKeyboardGeometry()
    }
    @objc private func keyboardHidden(_ notification: Notification) {
        keyboardScreenFrame = .zero
        publishKeyboardGeometry()
        webView?.scrollView.setContentOffset(.zero, animated: false)
    }
    private func publishKeyboardGeometry() {
        guard didLoadPage, webView != nil else { return }
        let frame = view.convert(keyboardScreenFrame, from: nil)
        let overlap = keyboardScreenFrame.isEmpty ? CGFloat.zero : view.bounds.intersection(frame).height
        // Existing private-chat fields stay intact; scene fields use explicit screen-space conversion.
        let screen = keyboardScreen ?? view.window?.screen ?? UIScreen.main
        let sceneFrame = screen.coordinateSpace.convert(keyboardScreenFrame, to: webView)
        let guide = view.keyboardLayoutGuide.layoutFrame
        let guideInWeb = webView.convert(guide, from: view)
        let hasKeyboard = !keyboardScreenFrame.isEmpty && sceneFrame.intersects(webView.bounds) && sceneFrame.minY < webView.bounds.maxY - 1
        let guideActive = hasKeyboard && guide.height > view.safeAreaInsets.bottom + 1 && guideInWeb.minY > 0
        let top = hasKeyboard ? min(webView.bounds.height, max(0, guideActive ? guideInWeb.minY : sceneFrame.minY)) : webView.bounds.height
        javascript(function: "window.__iosKeyboard", value: ["layoutHeight": view.bounds.height, "layoutWidth": view.bounds.width, "height": overlap.isFinite ? max(0, overlap) : 0,
            "sceneLayoutHeight": webView.bounds.height, "sceneLayoutWidth": webView.bounds.width, "sceneKeyboardTop": top,
            "sceneConvertedTop": sceneFrame.minY.isFinite ? sceneFrame.minY : webView.bounds.height,
            "sceneGuideTop": guideInWeb.minY, "sceneGuideActive": guideActive])
    }
    func scrollViewDidScroll(_ scrollView: UIScrollView) {
        // Prevent automatic root-page panning; nested HTML panels remain scrollable.
        if chatInputFocused && (abs(scrollView.contentOffset.y) > 0.5 || abs(scrollView.contentOffset.x) > 0.5) {
            scrollView.setContentOffset(.zero, animated: false)
        }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { didLoadPage = false; loadPage() }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { showError(error.localizedDescription) }

    private func showError(_ text: String) {
        let alert = UIAlertController(title: "空盒子加载失败", message: text, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "重试", style: .default) { _ in self.loadPage() })
        present(alert, animated: true)
    }

    @objc private func backgrounded() { webView?.evaluateJavaScript("window.EmptyBoxPersistence?.suspend();window.GameAudio?.stop()");recording.cancel();stopVoice();webView?.evaluateJavaScript("window.IOSCompanion ? window.IOSCompanion.flush() : (window.IOSBridge && window.IOSBridge.flush())") }
    @objc private func resumed() {
        guard didLoadPage else { return }
        webView.evaluateJavaScript("window.EmptyBoxPersistence?.resume();void 0;")
        if companionRoute != nil { webView.evaluateJavaScript("window.CompanionFeatures && window.CompanionFeatures.resume()",completionHandler:nil);return }
        NotificationService.authorization { allowed in
            let snapshot: [String: Any] = ["notifications": allowed, "pending": ProactiveService.shared.takePending()]
            self.javascript(function: "window.__iosResume", value: snapshot)
        }
    }
    func resumeFromNotification(_ info:[AnyHashable:Any]=[:]) {
        guard didLoadPage else{pendingNotification=info;return}
        resumed()
        guard let character=info["character"] as? String,["mizuhito"].contains(character) else{return}
        if let child=presentedViewController as? WebViewController,child.companionRoute != nil{
            child.webView.evaluateJavaScript("window.CompanionFeatures && window.CompanionFeatures.openChat('"+character+"')",completionHandler:nil)
        }else if presentedViewController == nil{
            webView.evaluateJavaScript("IOSBridge.request('companion.open',{route:'chat-"+character+"'}).catch(e=>IOSBridge.toast(e.message))",completionHandler:nil)
        }
    }

    private func javascript(function: String, value: Any) {
        guard let data = try? JSONSerialization.data(withJSONObject: value, options: [.fragmentsAllowed]) else { return }
        let json = String(decoding: data, as: UTF8.self)
        DispatchQueue.main.async { self.webView?.evaluateJavaScript("\(function) && \(function)(\(json))", completionHandler: nil) }
    }
    private func reply(_ id: String, result: Any = NSNull(), error: String? = nil) {
        javascript(function: "window.__iosReply", value: ["id": id, "value": result, "error": error as Any? ?? NSNull()])
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.frameInfo.request.url?.isFileURL == true,
              let body = message.body as? [String: Any], let id = body["id"] as? String, let action = body["action"] as? String else { return }
        let args = body["args"] as? [String: Any] ?? [:]
        guard !companionClosed else {reply(id,error:"页面已关闭，请返回主页重新进入");return}
        switch action {
        case "state.flush":
            guard args["key"] as? String == "emptybox.daily.v3",let value=args["value"] as? String,let revision=args["expectedRevision"] as? String else {reply(id,error:"存档格式错误");return}
            do {let saved=try statePersistence.write(value,expectedRevision:revision);reply(id,result:["revision":saved.revision])}
            catch {reply(id,error:error.localizedDescription)}
        case "state.export":
            do {
                guard presentedViewController == nil else {reply(id,error:"请先关闭当前弹窗再导出");return}
                guard let value=try statePersistence.read().value else {reply(id,error:"当前没有已保存的存档");return}
                let folder=FileManager.default.temporaryDirectory.appendingPathComponent("state-export-"+UUID().uuidString,isDirectory:true)
                try FileManager.default.createDirectory(at:folder,withIntermediateDirectories:true)
                let file=folder.appendingPathComponent("EmptyBox-local-backup.json")
                try Data(value.utf8).write(to:file,options:[.atomic,.completeFileProtectionUntilFirstUserAuthentication])
                let share=UIActivityViewController(activityItems:[file],applicationActivities:nil)
                share.popoverPresentationController?.sourceView=view
                share.popoverPresentationController?.sourceRect=CGRect(x:view.bounds.midX,y:view.bounds.midY,width:1,height:1)
                share.completionWithItemsHandler={ [weak self] _,completed,_,error in
                    try? FileManager.default.removeItem(at:folder)
                    self?.reply(id,result:["shared":completed],error:error?.localizedDescription)
                }
                present(share,animated:true)
            }catch{reply(id,error:error.localizedDescription)}
        case "local.reply":
            guard let parent=presentingViewController as? WebViewController else{reply(id,error:"原有离线引擎不可用，请返回日常后重试");return}
            let map=["mizuhito":"mizuhito"]
            let cid=map[args["character"] as? String ?? "mizuhito"] ?? "mizuhito"
            let payload=[cid,args["text"] as? String ?? ""]
            guard let bytes=try? JSONSerialization.data(withJSONObject:payload) else{reply(id,error:"本地消息格式错误");return};let json=String(decoding:bytes,as:UTF8.self)
            parent.webView.evaluateJavaScript("((a)=>Engine.reply(a[0],a[1],{place:'home'}))("+json+")"){value,error in
                if let error=error{self.reply(id,error:error.localizedDescription)}else{self.reply(id,result:value ?? NSNull())}
            }
        case "http.request":
            HTTPClient.request(url:args["url"] as? String ?? "",method:args["method"] as? String ?? "GET",headers:args["headers"] as? [String:String] ?? [:],body:Data(base64Encoded:args["bodyBase64"] as? String ?? "")){result in
                switch result{case .success(let value):self.reply(id,result:value);case .failure(let error):self.reply(id,error:error.localizedDescription)}
            }
        case "companion.open":
            guard companionRoute == nil,presentedViewController == nil else{reply(id,error:"扩展页面已经打开");return}
            webView.evaluateJavaScript("if(!IOSBridge.flush())throw Error('存档未完成，请重试后再切换页面');window.__companionOwnsState=true;JSON.parse(localStorage.getItem('emptybox.daily.v3')||'{}')"){value,error in
                guard error == nil else{self.reply(id,error:error?.localizedDescription);return}
                let child=WebViewController(companionRoute:args["route"] as? String ?? "home",seed:value as? [String:Any],ephemeral:self.keyboardTestCharacter != nil || self.ephemeral,stateStore:self.statePersistence){state in
                    UIApplication.shared.isIdleTimerDisabled=false
                    if let state=state { self.javascript(function:"window.__iosImportState",value:state) }
                    else { self.webView.evaluateJavaScript("window.__companionOwnsState=false;void 0;") }
                }
                child.modalPresentationStyle = .fullScreen;self.present(child,animated:true);self.reply(id,result:true)
            }
        case "companion.close":
            guard companionRoute != nil else{reply(id,error:"当前不是扩展页面");return}
            stopCompanionPlayback();UIApplication.shared.isIdleTimerDisabled=false
            let state=args["state"] as? [String:Any];let openSettings=args["openSettings"] as? Bool ?? false
            reply(id,result:true)
            let parent=self.presentingViewController as? WebViewController
            dismiss(animated:true){
                self.onCompanionClose?(state)
                if openSettings { parent?.javascript(function:"window.__iosOpenSettings",value:NSNull()) }
            }
        case "minimax.tts":
            do {
                let request=try MiniMaxSpeech.request(args)
                URLSession.shared.dataTask(with:request){data,response,error in
                    if let error=error { self.reply(id,error:error.localizedDescription);return }
                    do {
                        guard let http=response as? HTTPURLResponse else { throw MiniMaxSpeech.failure("MiniMax 没有返回 HTTP 响应") }
                        let audio=try MiniMaxSpeech.audio(data ?? Data(),status:http.statusCode)
                        self.reply(id,result:["data":audio.base64EncodedString(),"type":"audio/mpeg","bytes":audio.count])
                    } catch { self.reply(id,error:error.localizedDescription) }
                }.resume()
            } catch { reply(id,error:error.localizedDescription) }
        case "voice.play":
            stopVoice()
            guard let data=Data(base64Encoded:args["data"] as? String ?? ""),!data.isEmpty,data.count<=20_000_000 else{reply(id,error:"音频为空或超过20MB");return}
            do{
                let player=try AVAudioPlayer(data:data);player.delegate=self
                try AudioPlaybackSession.activate()
                audio=player;voiceReplyID=id
                if args["scene"] as? Bool == true {
                    sceneVoiceToken=args["token"] as? String;sceneVoiceCharacter=args["characterId"] as? String
                    sceneDucking=true;AudioPlaybackSession.sceneSpeech(true)
                }
                guard player.prepareToPlay(),player.play() else{throw MiniMaxSpeech.failure("音频无法播放，请重新生成")}
                if let token=sceneVoiceToken,let cid=sceneVoiceCharacter {
                    javascript(function:"window.__iosVoiceState",value:["state":"playing","token":token,"characterId":cid])
                }
            }catch{voiceReplyID=nil;audio=nil;finishSceneVoice();reply(id,error:error.localizedDescription)}
        case "voice.stop": stopVoice();reply(id,result:true)
        case "bgm.play":
            do {reply(id,result:try backgroundMusic.play(file:args["file"] as? String ?? "",volume:args["volume"] as? Double ?? 0.35,loop:args["loop"] as? Bool ?? true))}
            catch {reply(id,error:error.localizedDescription)}
        case "bgm.command":
            do {reply(id,result:try backgroundMusic.command(args))}catch{reply(id,error:error.localizedDescription)}
        case "notifications.status": NotificationService.authorization{allowed in self.reply(id,result:allowed)}
        case "notifications.schedule": NotificationService.schedule(args["notifications"] as? [[String:Any]] ?? []){error in self.reply(id,result:error == nil,error:error)}
        case "notifications.cancel":
            let items=args["notifications"] as? [[String:Any]] ?? []
            UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers:items.compactMap{$0["id"]}.map{"emptybox.special."+String(describing:$0)})
            reply(id,result:true)
        case "companion.background": ProactiveService.shared.syncCompanion(args["config"] as? [String:Any] ?? [:]);reply(id,result:true)
        case "companion.pending": reply(id,result:ProactiveService.shared.takeCompanionPending())
        case "record.start": recording.start{ok,error in self.reply(id,result:ok,error:error)}
        case "record.stop": do{reply(id,result:try recording.stop())}catch{reply(id,error:error.localizedDescription)}
        case "record.level": reply(id,result:recording.level())
        case "speech.authorize": speechRecognition.authorize{allowed,error in self.reply(id,result:allowed,error:error)}
        case "record.transcribe": recording.stopForSpeech{result in
            switch result {
            case .failure(let error): self.reply(id,error:error.localizedDescription)
            case .success(let file): self.speechRecognition.transcribe(file:file){text,error in
                try? FileManager.default.removeItem(at:file)
                if let text { self.reply(id,result:["text":text]) } else { self.reply(id,error:error ?? "语音识别失败，请再试一次") }
            }
            }
        }
        case "record.cancel": recording.cancel();speechRecognition.cancel();reply(id,result:true)
        case "media.state":do{try media.update(args);reply(id,result:true)}catch{reply(id,error:error.localizedDescription)}
        case "netease.login":
            guard presentedViewController == nil else{reply(id,error:"请先关闭当前弹窗");return}
            let login=NetEaseLoginController();login.completion={success in self.reply(id,result:success)}
            let nav=UINavigationController(rootViewController:login);nav.modalPresentationStyle = .fullScreen
            present(nav,animated:true)
        case "netease.account":NetEaseMusicService.shared.account{result in
            switch result{case .success(let value):self.reply(id,result:value);case .failure(let error):self.reply(id,error:error.localizedDescription)}
        }
        case "netease.favorites":NetEaseMusicService.shared.favorites{result in
            switch result{case .success(let value):self.reply(id,result:value);case .failure(let error):self.reply(id,error:error.localizedDescription)}
        }
        case "netease.logout":NetEaseMusicService.shared.logout{self.reply(id,result:true)}
        case "netease.play":
            NetEaseMusicService.shared.playable(id:args["id"] as? String ?? ""){result in
                switch result{
                case .success(let value):
                    guard let raw=value["url"] as? String,let url=URL(string:raw) else{self.reply(id,error:"网易云音源为空");return}
                    self.media.stream(url:url,title:args["title"] as? String ?? "网易云音乐"){error in self.reply(id,result:error == nil,error:error)}
                case .failure(let error):self.reply(id,error:error.localizedDescription)
                }
            }
        case "media.import":
            guard let data=Data(base64Encoded:args["data"] as? String ?? ""),data.count<=120_000_000 else{reply(id,error:"音频数据为空或超过120MB");return}
            do{reply(id,result:try media.loadMusic(data))}catch{reply(id,error:error.localizedDescription)}
        case "media.command":do{try media.command(args);reply(id,result:true)}catch{reply(id,error:error.localizedDescription)}
        case "audio.speaker":
            do{try AVAudioSession.sharedInstance().overrideOutputAudioPort((args["enabled"] as? Bool ?? true) ? .speaker : .none);reply(id,result:true)}catch{reply(id,error:error.localizedDescription)}
        case "appearance":
            overrideUserInterfaceStyle=(args["dark"] as? Bool ?? true) ? .dark:.light
            setNeedsStatusBarAppearanceUpdate();reply(id,result:true)
        case "idle": UIApplication.shared.isIdleTimerDisabled=args["active"] as? Bool ?? false;reply(id,result:true)
        case "statusbar":statusHidden=args["hidden"] as? Bool ?? false;setNeedsStatusBarAppearanceUpdate();reply(id,result:true)
        case "orientation":
            landscapeAllowed=args["landscape"] as? Bool ?? false
            setNeedsUpdateOfSupportedInterfaceOrientations()
            if let scene=view.window?.windowScene{scene.requestGeometryUpdate(.iOS(interfaceOrientations:landscapeAllowed ? .landscapeRight : .portrait)){error in
                self.javascript(function:"window.__iosOrientationError",value:error.localizedDescription)
            }}
            reply(id,result:true)

        case "http":
            HTTPClient.post(url: args["url"] as? String ?? "", headers: args["headers"] as? [String: String] ?? [:], body: args["body"] as? String ?? "{}") { result in
                switch result {
                case .success(let value): self.reply(id, result: value)
                case .failure(let error): self.reply(id, error: error.localizedDescription)
                }
            }
        case "notifications.request":
            NotificationService.request { allowed, error in self.reply(id, result: allowed, error: error); self.resumed() }
        case "notifications.test":
            NotificationService.authorization { allowed in
                guard allowed else { self.reply(id, error: "请先开启通知权限"); return }
                NotificationService.test { error in self.reply(id, result: error == nil, error: error) }
            }
        case "context": ProactiveService.shared.sync(args["json"] as? String ?? "{}"); reply(id, result: true)
        case "proactive": ProactiveService.shared.setEnabled(args["enabled"] as? Bool ?? true); reply(id, result: true)
        case "clipboard": UIPasteboard.general.string = args["text"] as? String ?? ""; reply(id, result: true)
        case "persona.export":
            do {
                guard presentedViewController == nil else { reply(id, error: "请先关闭当前弹窗再导出"); return }
                let data = try PersonaExport.data(from: args["text"] as? String ?? "")
                let folder = FileManager.default.temporaryDirectory.appendingPathComponent("persona-" + UUID().uuidString, isDirectory: true)
                try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
                let file = folder.appendingPathComponent("EmptyBox-persona.json")
                try data.write(to: file, options: .atomic)
                let share = UIActivityViewController(activityItems: [file], applicationActivities: nil)
                share.popoverPresentationController?.sourceView = view
                share.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
                share.completionWithItemsHandler = { [weak self] _, completed, _, error in
                    try? FileManager.default.removeItem(at: folder)
                    self?.reply(id, result: ["shared": completed], error: error?.localizedDescription)
                }
                present(share, animated: true)
            } catch { reply(id, error: error.localizedDescription) }
        case "keyboard.focus":
            chatInputFocused = args["focused"] as? Bool ?? false
            webView.scrollView.setContentOffset(.zero, animated: false)
            publishKeyboardGeometry()
            reply(id, result: true)
        case "open": openURL(args["url"] as? String ?? "", id: id)
        case "speak": speak(args); reply(id, result: true)
        case "stop": stopVoice(); reply(id, result: true)
        case "settings":
            if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
            reply(id, result: true)
        default: reply(id, error: "未实现的原生方法：" + action)
        }
    }

    private func openURL(_ raw: String, id: String) {
        guard let url = URL(string: raw), ["http", "https"].contains(url.scheme?.lowercased() ?? "") else { reply(id, error: "链接格式不支持"); return }
        UIApplication.shared.open(url, options: [:]) { opened in
            self.reply(id, result: opened)
        }
    }

    private func finishSceneVoice() {
        if let token=sceneVoiceToken,let cid=sceneVoiceCharacter { javascript(function:"window.__iosVoiceState",value:["state":"stopped","token":token,"characterId":cid]) }
        sceneVoiceToken=nil;sceneVoiceCharacter=nil
        if sceneDucking { sceneDucking=false;AudioPlaybackSession.sceneSpeech(false) }
    }
    func audioPlayerDidFinishPlaying(_ player:AVAudioPlayer,successfully flag:Bool){
        guard audio === player else { return };finishSceneVoice()
        if let id=voiceReplyID{voiceReplyID=nil;reply(id,result:flag,error:flag ? nil:"音频播放未完成")}
        audio=nil
    }
    func audioPlayerDecodeErrorDidOccur(_ player:AVAudioPlayer,error:Error?){
        guard audio === player else { return };finishSceneVoice()
        if let id=voiceReplyID{voiceReplyID=nil;reply(id,error:error?.localizedDescription ?? "音频解码失败")};audio=nil
    }
    private func stopVoice() {
        finishSceneVoice()
        if let id=voiceReplyID{voiceReplyID=nil;reply(id,result:["cancelled":true])}
        voiceGeneration += 1; audioTask?.cancel(); audioTask = nil
        speech.stopSpeaking(at: .immediate); audio?.stop(); audio = nil
    }
    private func speak(_ args: [String: Any]) {
        stopVoice()
        let text = args["text"] as? String ?? ""
        guard !text.isEmpty else { return }
        try? AudioPlaybackSession.activate()
        if args["mode"] as? String == "deepseek", let url = URL(string: args["url"] as? String ?? ""), ["http", "https"].contains(url.scheme ?? "") {
            let generation = voiceGeneration
            var request = URLRequest(url: url, timeoutInterval: 30); request.httpMethod = "POST"
            request.setValue("Bearer " + (args["key"] as? String ?? ""), forHTTPHeaderField: "Authorization")
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try? JSONSerialization.data(withJSONObject: ["input": text, "voice": args["voice"] as? String ?? "tide"])
            audioTask = URLSession.shared.dataTask(with: request) { data, response, error in
                DispatchQueue.main.async {
                    guard generation == self.voiceGeneration else { return }
                    if let data = data, let response = response as? HTTPURLResponse, (200...299).contains(response.statusCode), let player = try? AVAudioPlayer(data: data) {
                        self.audio = player; player.play()
                    } else { self.systemSpeak(text, args: args) }
                }
            }
            audioTask?.resume()
        } else { systemSpeak(text, args: args) }
    }
    private func systemSpeak(_ text: String, args: [String: Any]) {
        let utterance = AVSpeechUtterance(string: text)
        utterance.voice = AVSpeechSynthesisVoice(language: "zh-CN")
        utterance.pitchMultiplier = min(2, max(0.5, (args["pitch"] as? NSNumber)?.floatValue ?? 1))
        utterance.rate = min(0.65, max(0.25, ((args["rate"] as? NSNumber)?.floatValue ?? 1) * AVSpeechUtteranceDefaultSpeechRate))
        speech.speak(utterance)
    }
    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) { webView.evaluateJavaScript("window.__onSpeakEnd && window.__onSpeakEnd()") }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = navigationAction.request.url else { decisionHandler(.cancel); return }
        if url.isFileURL || url.absoluteString == "about:blank" { decisionHandler(.allow); return }
        decisionHandler(.cancel)
        if navigationAction.navigationType == .linkActivated { openURL(url.absoluteString, id: "navigation") }
    }
    func webView(_ webView:WKWebView,runJavaScriptTextInputPanelWithPrompt prompt:String,defaultText:String?,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping (String?)->Void) {
        let prefix="emptybox-state-v1:"
        if prompt == prefix {
            var answer:[String:Any]
            do {
                guard !companionClosed,frame.isMainFrame,let url=frame.request.url,url.isFileURL,
                      let webRoot=Bundle.main.resourceURL?.appendingPathComponent("Web").standardizedFileURL.path,
                      url.standardizedFileURL.path.hasPrefix(webRoot+"/"),
                      let bytes=defaultText.map({Data($0.utf8)}),
                      let command=try JSONSerialization.jsonObject(with:bytes) as? [String:Any],command["key"] as? String == "emptybox.daily.v3"
                else {throw NSError(domain:"EmptyBoxState",code:2,userInfo:[NSLocalizedDescriptionKey:"存档请求不属于当前应用页面。"])}
                let snapshot:DurableStateStore.Snapshot
                if command["op"] as? String == "read" {snapshot=try statePersistence.read()}
                else if command["op"] as? String == "write",let value=command["value"] as? String,let revision=command["expectedRevision"] as? String {snapshot=try statePersistence.write(value,expectedRevision:revision)}
                else {throw NSError(domain:"EmptyBoxState",code:3,userInfo:[NSLocalizedDescriptionKey:"存档操作格式错误。"])}
                answer=["ok":true,"value":snapshot.value as Any? ?? NSNull(),"revision":snapshot.revision,"recovered":snapshot.recovered]
            } catch {answer=["ok":false,"error":error.localizedDescription]}
            let data=try? JSONSerialization.data(withJSONObject:answer)
            completionHandler(data.map{String(decoding:$0,as:UTF8.self)});return
        }
        let alert=UIAlertController(title:"空盒子",message:prompt,preferredStyle:.alert)
        alert.addTextField{$0.text=defaultText}
        alert.addAction(UIAlertAction(title:"取消",style:.cancel){_ in completionHandler(nil)})
        alert.addAction(UIAlertAction(title:"确定",style:.default){_ in completionHandler(alert.textFields?.first?.text)})
        present(alert,animated:true)
    }
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let alert = UIAlertController(title: "空盒子", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "好", style: .default) { _ in completionHandler() }); present(alert, animated: true)
    }
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = UIAlertController(title: "空盒子", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "取消", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "确定", style: .destructive) { _ in completionHandler(true) }); present(alert, animated: true)
    }
}
