import Foundation
import AVFoundation

final class RecordingService {
    private var recorder: AVAudioRecorder?
    private var url: URL?
    private var limit: Timer?

    func start(completion: @escaping (Bool, String?) -> Void) {
        AVAudioSession.sharedInstance().requestRecordPermission { allowed in
            DispatchQueue.main.async {
                guard allowed else { completion(false,"麦克风权限被拒绝，请在系统设置中允许");return }
                self.cancel()
                do {
                    let session=AVAudioSession.sharedInstance()
                    try session.setCategory(.playAndRecord,mode:.voiceChat,options:[.defaultToSpeaker,.allowBluetooth])
                    try session.setActive(true)
                    let file=FileManager.default.temporaryDirectory.appendingPathComponent("emptybox-"+UUID().uuidString+".wav")
                    let settings:[String:Any]=[AVFormatIDKey:kAudioFormatLinearPCM,AVSampleRateKey:16000,AVNumberOfChannelsKey:1,AVLinearPCMBitDepthKey:16,AVLinearPCMIsFloatKey:false,AVLinearPCMIsBigEndianKey:false]
                    let recorder=try AVAudioRecorder(url:file,settings:settings)
                    recorder.isMeteringEnabled=true
                    guard recorder.record() else { throw NSError(domain:"Recording",code:1,userInfo:[NSLocalizedDescriptionKey:"无法启动录音"]) }
                    self.recorder=recorder;self.url=file
                    self.limit=Timer.scheduledTimer(withTimeInterval:120,repeats:false){_ in self.recorder?.stop()}
                    completion(true,nil)
                }catch{self.cancel();completion(false,error.localizedDescription)}
            }
        }
    }
    func stop() throws -> [String:Any] {
        guard let file=url,recorder != nil else { throw NSError(domain:"Recording",code:2,userInfo:[NSLocalizedDescriptionKey:"当前没有录音"]) }
        recorder?.stop();limit?.invalidate()
        defer{cancel()}
        let bytes=try Data(contentsOf:file)
        guard bytes.count>44 else { throw NSError(domain:"Recording",code:3,userInfo:[NSLocalizedDescriptionKey:"录音为空"]) }
        return ["data":bytes.base64EncodedString(),"type":"audio/wav","bytes":bytes.count]
    }
    func stopForSpeech(completion: @escaping (Result<URL,Error>) -> Void) {
        guard let file=url,recorder != nil else {
            completion(.failure(NSError(domain:"Recording",code:2,userInfo:[NSLocalizedDescriptionKey:"当前没有录音"])))
            return
        }
        recorder?.stop();limit?.invalidate();limit=nil;recorder=nil;url=nil
        do {
            let bytes=try Data(contentsOf:file)
            guard bytes.count>44 else { throw NSError(domain:"Recording",code:3,userInfo:[NSLocalizedDescriptionKey:"录音为空"]) }
            completion(.success(file))
        } catch { try? FileManager.default.removeItem(at:file);completion(.failure(error)) }
    }
    func level() -> Double {
        guard let recorder=recorder,recorder.isRecording else { return -160 }
        recorder.updateMeters()
        // Peak tracking catches quiet speech that the averaged meter can miss at the start of a phrase.
        return max(Double(recorder.averagePower(forChannel:0)),Double(recorder.peakPower(forChannel:0))-8)
    }
    func cancel(){limit?.invalidate();limit=nil;recorder?.stop();recorder=nil;if let file=url{try? FileManager.default.removeItem(at:file)};url=nil}
}
