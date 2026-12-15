import Foundation
import AVFoundation

/// Bundled game music has its own player, independent of TTS and listening-room tracks.
final class BackgroundMusicService: NSObject, AVAudioPlayerDelegate {
    private static weak var activeService: BackgroundMusicService?
    private var player: AVAudioPlayer?
    private var fileName: String?
    private var timer: Timer?
    private var observers: [NSObjectProtocol] = []
    private var wantsPlayback = false
    private var sceneDucked = false
    private var userVolume: Float = 0.35
    var progress: (([String:Any]) -> Void)?

    override init() {
        super.init()
        let center=NotificationCenter.default
        observers.append(center.addObserver(forName:AudioPlaybackSession.sceneSpeechChanged,object:nil,queue:.main){[weak self] note in
            guard let self=self else{return};self.sceneDucked=note.userInfo?["active"] as? Bool ?? false
            self.player?.volume=self.userVolume * (self.sceneDucked ? 0.2:1)
        })
        observers.append(center.addObserver(forName:AVAudioSession.interruptionNotification,object:nil,queue:.main){[weak self] note in
            guard let self=self,let raw=note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
                  let type=AVAudioSession.InterruptionType(rawValue:raw) else{return}
            if type == .began { self.player?.pause();self.publish() }
            else if self.wantsPlayback {
                let options=AVAudioSession.InterruptionOptions(rawValue:note.userInfo?[AVAudioSessionInterruptionOptionKey] as? UInt ?? 0)
                if options.contains(.shouldResume) { do { try AudioPlaybackSession.activate();self.player?.play() } catch { self.publish(error:error.localizedDescription) } }
                self.publish()
            }
        })
        observers.append(center.addObserver(forName:AVAudioSession.routeChangeNotification,object:nil,queue:.main){[weak self] note in
            if let raw=note.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt,
               AVAudioSession.RouteChangeReason(rawValue:raw) == .oldDeviceUnavailable { self?.pause() }
        })
    }

    static func bundledURL(file:String) throws -> URL {
        guard !file.isEmpty,file == (file as NSString).lastPathComponent,!file.contains(".."),["m4a","wav"].contains((file as NSString).pathExtension.lowercased()),
              let root=Bundle.main.resourceURL?.appendingPathComponent("Web/GamePrivate/bgm",isDirectory:true) else { throw failure("背景音乐文件名无效") }
        let url=root.appendingPathComponent(file)
        guard FileManager.default.fileExists(atPath:url.path) else { throw failure("安装包中缺少这首背景音乐") }
        return url
    }

    @discardableResult func play(file:String,volume:Double,loop:Bool=true) throws -> [String:Any] {
        let url=try Self.bundledURL(file:file)
        if player == nil || fileName != file {
            player?.stop()
            let next=try AVAudioPlayer(contentsOf:url)
            next.delegate=self
            guard next.prepareToPlay() else { throw Self.failure("背景音乐无法解码") }
            player=next;fileName=file
        }
        if let active=Self.activeService,active !== self { active.pause() }
        Self.activeService=self
        try AudioPlaybackSession.activate()
        player?.numberOfLoops=loop ? -1:0
        userVolume=Float(min(1,max(0,volume)));player?.volume=userVolume * (sceneDucked ? 0.2:1)
        guard player?.play() == true else { throw Self.failure("背景音乐启动失败，请重试") }
        wantsPlayback=true
        if timer == nil { timer=Timer.scheduledTimer(withTimeInterval:0.5,repeats:true){[weak self]_ in self?.publish()} }
        publish();return snapshot
    }

    @discardableResult func command(_ args:[String:Any]) throws -> [String:Any] {
        switch args["command"] as? String ?? "" {
        case "pause":pause()
        case "volume":userVolume=Float(min(1,max(0,args["volume"] as? Double ?? 0.35)));player?.volume=userVolume * (sceneDucked ? 0.2:1)
        case "seek":if let player=player { player.currentTime=min(player.duration,max(0,args["time"] as? Double ?? 0)) }
        case "loop":player?.numberOfLoops=(args["enabled"] as? Bool ?? true) ? -1:0
        default:throw Self.failure("未支持的背景音乐操作")
        }
        publish();return snapshot
    }
    func pause(){wantsPlayback=false;player?.pause();publish()}
    func stop(){wantsPlayback=false;timer?.invalidate();timer=nil;player?.stop();player=nil;fileName=nil;if Self.activeService === self { Self.activeService=nil };publish()}
    var snapshot:[String:Any]{["file":fileName ?? "","duration":player?.duration ?? 0.0,"elapsed":player?.currentTime ?? 0.0,"paused":!(player?.isPlaying ?? false),"volume":Double(userVolume),"loop":(player?.numberOfLoops ?? -1) == -1]}
    private func publish(error:String?=nil){var state=snapshot;if let error=error{state["error"]=error};progress?(state)}
    func audioPlayerDecodeErrorDidOccur(_ player:AVAudioPlayer,error:Error?){wantsPlayback=false;publish(error:error?.localizedDescription ?? "背景音乐解码失败")}
    func audioPlayerDidFinishPlaying(_ player:AVAudioPlayer,successfully flag:Bool){wantsPlayback=false;publish()}
    private static func failure(_ text:String)->NSError{NSError(domain:"EmptyBox.BGM",code:1,userInfo:[NSLocalizedDescriptionKey:text])}
    deinit {timer?.invalidate();player?.stop();for token in observers {NotificationCenter.default.removeObserver(token)}}
}
