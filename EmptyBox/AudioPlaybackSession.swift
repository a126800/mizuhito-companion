import AVFoundation

/// Only explicit playback commands configure the session; progress updates never do.
enum AudioPlaybackSession {
    static let sceneSpeechChanged = Notification.Name("EmptyBox.SceneSpeechChanged")
    static func sceneSpeech(_ active: Bool) {
        NotificationCenter.default.post(name: sceneSpeechChanged, object: nil, userInfo: ["active": active])
    }
    static func activate() throws {
        let session = AVAudioSession.sharedInstance()
        let options: AVAudioSession.CategoryOptions = [.mixWithOthers]
        if session.category != .playback || session.mode != .default || session.categoryOptions != options {
            try session.setCategory(.playback, mode: .default, options: options)
        }
        try session.setActive(true)
    }
}
