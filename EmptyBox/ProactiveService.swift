import Foundation
import BackgroundTasks
import Security

// Background refresh is opportunistic on iOS, not an Android-style permanent service.
final class ProactiveService {
    static let shared = ProactiveService()
    static let identifier = "com.lily.emptybox.ios21.refresh"
    private let defaults = UserDefaults.standard
    private init() {
        let d=UserDefaults.standard
        if d.string(forKey: "companion.persona.namespace") != "mizuhito-v1" {
            for key in ["emptybox.context","emptybox.pending","emptybox.companion.pending","emptybox.sent"] { d.removeObject(forKey:key) }
            d.set("mizuhito-v1",forKey:"companion.persona.namespace")
            NotificationService.cancelAutomatic()
        }
    }
    private let queue = DispatchQueue(label: "emptybox.proactive")

    private func keyQuery() -> [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "com.lily.emptybox.ios21.ai", kSecAttrAccount as String: "api-key"]
    }

    private func saveKey(_ key: String) {
        let query = keyQuery()
        SecItemDelete(query as CFDictionary)
        guard !key.isEmpty else { return }
        var item = query
        item[kSecValueData as String] = Data(key.utf8)
        item[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        SecItemAdd(item as CFDictionary, nil)
    }

    private func readKey() -> String {
        var query = keyQuery()
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        var result: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess, let data = result as? Data else { return "" }
        return String(data: data, encoding: .utf8) ?? ""
    }

    func sync(_ raw: String) {
        guard let data = raw.data(using: .utf8), var context = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { return }
        let key = context.removeValue(forKey: "key") as? String ?? ""
        saveKey(key)
        defaults.set(context, forKey: "emptybox.context")
    }

    func setEnabled(_ enabled: Bool) {
        defaults.set(enabled, forKey: "emptybox.proactive.enabled")
        if enabled { schedule() } else {
            BGTaskScheduler.shared.cancel(taskRequestWithIdentifier: Self.identifier)
            NotificationService.cancelAutomatic()
            queue.sync{defaults.set([],forKey:"emptybox.pending");defaults.set([],forKey:"emptybox.companion.pending")}
        }
    }

    func syncCompanion(_ config:[String:Any]) {
        let enabled=config["enabled"] as? Bool ?? false
        if !enabled {
            if config["proactive"] as? Bool == false || defaults.dictionary(forKey:"emptybox.context")?["companion"] as? Bool == true{setEnabled(false)}
            return
        }
        let endpoint=config["endpoint"] as? String ?? ""
        let base=endpoint.hasSuffix("/chat/completions") ? String(endpoint.dropLast(17)) : endpoint
        let context:[String:Any]=["key":config["apiKey"] as? String ?? "","base":base,"model":config["model"] as? String ?? "deepseek-chat","persona":config["system"] as? String ?? "","user":"你","lastChat":Date().timeIntervalSince1970*1000,"character":config["character"] as? String ?? "mizuhito","companion":true]
        if let data=try? JSONSerialization.data(withJSONObject:context),let raw=String(data:data,encoding:.utf8){sync(raw)}
        setEnabled(enabled)
    }

    func takeCompanionPending()->[[String:Any]] {
        var result=queue.sync { () -> [[String:Any]] in
            let values=defaults.array(forKey:"emptybox.companion.pending") as? [[String:Any]] ?? []
            defaults.set([],forKey:"emptybox.companion.pending");return values
        }
        result+=takePending().map{["character":"mizuhito","text":$0,"ts":Date().timeIntervalSince1970*1000]}
        return result
    }

    func register() {
        BGTaskScheduler.shared.register(forTaskWithIdentifier: Self.identifier, using: nil) { task in
            guard let refresh = task as? BGAppRefreshTask else { task.setTaskCompleted(success: false); return }
            self.schedule()
            let request = self.generate { success in refresh.setTaskCompleted(success: success) }
            refresh.expirationHandler = { request?.cancel() }
        }
    }

    func schedule() {
        guard defaults.object(forKey: "emptybox.proactive.enabled") as? Bool ?? true else { return }
        let request = BGAppRefreshTaskRequest(identifier: Self.identifier)
        request.earliestBeginDate = Date(timeIntervalSinceNow: 45 * 60)
        do { try BGTaskScheduler.shared.submit(request) }
        catch { defaults.set(error.localizedDescription, forKey: "emptybox.background.error") }
    }

    func takePending() -> [String] {
        queue.sync {
            let messages = defaults.stringArray(forKey: "emptybox.pending") ?? []
            defaults.set([], forKey: "emptybox.pending")
            return messages
        }
    }

    @discardableResult
    func generate(completion: @escaping (Bool) -> Void) -> URLSessionDataTask? {
        guard defaults.object(forKey:"emptybox.proactive.enabled") as? Bool != false else{completion(true);return nil}
        let hour = Calendar.current.component(.hour, from: Date())
        guard hour >= 9 && hour < 23,
              let context = defaults.dictionary(forKey: "emptybox.context"),
              let base = context["base"] as? String, !base.isEmpty else { completion(true); return nil }
        let lastChat = context["lastChat"] as? Double ?? 0
        guard Date().timeIntervalSince1970 * 1000 - lastChat >= 2100000 else { completion(true); return nil }
        let key = readKey()
        guard !key.isEmpty else { completion(true); return nil }
        let persona = context["persona"] as? String ?? ""
        let name = context["user"] as? String ?? "Lily"
        let memory = context["memories"] as? String ?? ""
        let recent = context["recent"] as? String ?? ""
        let others = context["others"] as? String ?? ""
        let history = defaults.stringArray(forKey: "emptybox.sent") ?? []
        let legacySystem = "你就是《蝶之毒 华之锁》里的 瑞人 本人。你的身份：\(persona)。你记得关于 \(name) 的事：\(memory)。现在没有人正在和你说话。你一个人在屋子里，可以想起她，也可以不想。规则：不要写「在吗」「你好」这种空话；不要重复你最近发过的内容；一次只说 1~2 句，像真人发微信；不要解释、不要加引号、不要写旁白。"
        let isCompanion=context["companion"] as? Bool ?? false
        let system = (isCompanion ? persona : legacySystem) + ConversationClock.context()
        let user = "距离上次说话约 \(Int((Date().timeIntervalSince1970 * 1000 - lastChat) / 60000)) 分钟。\n你们最近聊过：\(recent)\n其他角色最近对话：\(others)\n你最近主动发给她的：\(history.joined(separator: "\n"))\n如果不想打扰她，只输出：SKIP；如果想找她，就写要发的那句话。"
        var payload: [String: Any] = ["model": context["model"] as? String ?? "deepseek-flash", "messages": [["role": "system", "content": system], ["role": "user", "content": user]], "temperature": 1.0, "max_tokens": 120, "stream": false]
        if base.contains("deepseek.com") { payload["thinking"] = ["type": "disabled"] }
        guard let bytes = try? JSONSerialization.data(withJSONObject: payload), let body = String(data: bytes, encoding: .utf8) else { completion(false); return nil }
        guard let endpoint=ModelEndpoint.url(base) else{completion(false);return nil}
        return HTTPClient.post(url: endpoint, headers: ["Content-Type": "application/json", "Authorization": "Bearer " + key], body: body) { result in
            guard case .success(let response) = result, let status = response["status"] as? Int, (200...299).contains(status),
                  let text = response["text"] as? String, let data = text.data(using: .utf8),
                  let json = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
                  let choices = json["choices"] as? [[String: Any]], let message = choices.first?["message"] as? [String: Any],
                  let raw = message["content"] as? String else { completion(false); return }
            let line = raw.trimmingCharacters(in: .whitespacesAndNewlines).trimmingCharacters(in: CharacterSet(charactersIn: "\"'“”"))
            guard self.defaults.object(forKey:"emptybox.proactive.enabled") as? Bool != false,!history.contains(line) else{completion(true);return}
            guard !line.isEmpty, !line.hasPrefix("SKIP"), !line.hasPrefix("【SKIP") else { completion(true); return }
            self.queue.sync {
                if isCompanion {
                    var pending=self.defaults.array(forKey:"emptybox.companion.pending") as? [[String:Any]] ?? []
                    pending.append(["character":context["character"] as? String ?? "mizuhito","text":line,"ts":Date().timeIntervalSince1970*1000])
                    self.defaults.set(Array(pending.suffix(30)),forKey:"emptybox.companion.pending")
                } else {
                    var pending = self.defaults.stringArray(forKey: "emptybox.pending") ?? []
                    pending.append(line); self.defaults.set(Array(pending.suffix(30)), forKey: "emptybox.pending")
                }
                self.defaults.set(Array((history + [line]).suffix(5)), forKey: "emptybox.sent")
            }
            NotificationService.postMessage(line,character:isCompanion ? (context["character"] as? String ?? "mizuhito") : nil)
            completion(true)
        }
    }
}
