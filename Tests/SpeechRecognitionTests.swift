import XCTest
import Speech
@testable import EmptyBox

final class SpeechRecognitionTests: XCTestCase {
    func testPermissionErrorsAreActionableAndAuthorizationIsAllowed() {
        XCTAssertNil(SpeechRecognitionService.permissionError(.authorized))
        XCTAssertTrue(SpeechRecognitionService.permissionError(.denied)?.contains("设置") == true)
        XCTAssertNotNil(SpeechRecognitionService.permissionError(.restricted))
        XCTAssertNotNil(SpeechRecognitionService.permissionError(.notDetermined))
        XCTAssertNotNil(Bundle.main.object(forInfoDictionaryKey:"NSSpeechRecognitionUsageDescription"))
    }

    @MainActor func testMissingRecordingFailsBeforeAuthorizationAndCompletesOnce() {
        let service=SpeechRecognitionService()
        let missing=FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString+".wav")
        var count=0
        service.transcribe(file:missing){text,error in
            count += 1
            XCTAssertNil(text)
            XCTAssertTrue(error?.contains("不存在") == true)
        }
        service.cancel()
        XCTAssertEqual(count,1)
    }

    func testWebRoutesNeverSendSpeechToOldProviderOrDecodeNativeWavAgain() throws {
        let root=Bundle.main.resourceURL!.appendingPathComponent("Web")
        let app=try String(contentsOf:root.appendingPathComponent("Companion/app.js"),encoding:.utf8)
        let adapter=try String(contentsOf:root.appendingPathComponent("Companion/ios-adapter.js"),encoding:.utf8)
        XCTAssertFalse(app.contains("/tools/asr"))
        XCTAssertTrue(app.contains("IOSCompanion.recordTranscribe()"))
        XCTAssertTrue(app.contains("IOSCompanion.speechAuthorize()"))
        XCTAssertTrue(adapter.contains("request('record.transcribe')"))
        XCTAssertTrue(adapter.contains("request('speech.authorize')"))
    }
}
