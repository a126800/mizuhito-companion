import Foundation
import Speech

/// Each turn owns its recorded file through recognition completion or cancellation.
final class SpeechRecognitionService {
    private let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "zh-CN"))
    private var task: SFSpeechRecognitionTask?
    private var timeout: DispatchWorkItem?
    private var generation = 0
    private var completion: ((String?, String?) -> Void)?
    private var file: URL?

    static func permissionError(_ status: SFSpeechRecognizerAuthorizationStatus) -> String? {
        switch status {
        case .authorized: return nil
        case .denied: return "语音识别权限未开启，请在 iPhone 设置中允许本应用使用语音识别"
        case .restricted: return "此设备限制了语音识别，请检查系统限制"
        case .notDetermined: return "语音识别授权尚未完成，请重试"
        @unknown default: return "语音识别授权状态未知"
        }
    }

    func authorize(completion: @escaping (Bool, String?) -> Void) {
        SFSpeechRecognizer.requestAuthorization { status in
            DispatchQueue.main.async {
                let error = Self.permissionError(status)
                completion(error == nil, error)
            }
        }
    }

    func transcribe(file: URL, completion: @escaping (String?, String?) -> Void) {
        cancel()
        self.file = file
        self.completion = completion
        let token = generation
        guard FileManager.default.fileExists(atPath: file.path) else {
            finish(token: token, text: nil, error: "录音文件不存在，请重新说话"); return
        }
        authorize { [weak self] allowed, permissionError in
            guard let self, self.generation == token else { return }
            guard allowed else { self.finish(token: token, text: nil, error: permissionError); return }
            guard let recognizer = self.recognizer else {
                self.finish(token: token, text: nil, error: "系统不支持普通话识别"); return
            }
            let offline = recognizer.supportsOnDeviceRecognition
            guard offline || recognizer.isAvailable else {
                self.finish(token: token, text: nil, error: "系统中文识别暂不可用；此设备需要连接 Apple 识别服务"); return
            }
            let request = SFSpeechURLRecognitionRequest(url: file)
            request.shouldReportPartialResults = false
            request.taskHint = .dictation
            request.requiresOnDeviceRecognition = offline
            self.task = recognizer.recognitionTask(with: request) { [weak self] result, error in
                DispatchQueue.main.async {
                    guard let self, self.generation == token else { return }
                    if let result, result.isFinal {
                        let text = result.bestTranscription.formattedString.trimmingCharacters(in: .whitespacesAndNewlines)
                        self.finish(token: token, text: text.isEmpty ? nil : text,
                                    error: text.isEmpty ? "没有识别到语音，请再说一次" : nil)
                    } else if let error {
                        let mode = offline ? "本机中文识别" : "系统在线中文识别"
                        self.finish(token: token, text: nil, error: mode + "失败：" + error.localizedDescription)
                    }
                }
            }
            let timeout = DispatchWorkItem { [weak self] in
                self?.finish(token: token, text: nil, error: "中文语音识别超时，请再说一次")
            }
            self.timeout = timeout
            DispatchQueue.main.asyncAfter(deadline: .now() + 22, execute: timeout)
        }
    }

    private func finish(token: Int, text: String?, error: String?) {
        guard generation == token, let callback = completion else { return }
        completion = nil
        generation += 1
        timeout?.cancel(); timeout = nil
        task?.cancel(); task = nil
        if let file { try? FileManager.default.removeItem(at: file) }
        file = nil
        callback(text, error)
    }

    func cancel() {
        if completion != nil { finish(token: generation, text: nil, error: "语音识别已取消") }
        else { generation += 1; timeout?.cancel(); timeout = nil; task?.cancel(); task = nil }
    }
}
