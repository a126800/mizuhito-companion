import XCTest
@testable import EmptyBox

final class MiniMaxSpeechPresetTests:XCTestCase {
    func testMizuhitoPresetUsesMainlandMiniMaxEndpoint()throws {
        let request=try MiniMaxSpeech.request(["key":"test-key","region":"cn","text":"来てくれたんだ。","voice":"Japanese_IntellectualSenior","model":"speech-02-hd","speed":0.92])
        XCTAssertEqual(request.url?.host,"api.minimaxi.com")
        XCTAssertEqual(request.url?.path,"/v1/t2a_v2")
        XCTAssertEqual(request.value(forHTTPHeaderField:"Authorization"),"Bearer test-key")
        let body=try XCTUnwrap(request.httpBody.flatMap{try JSONSerialization.jsonObject(with:$0) as? [String:Any]})
        XCTAssertEqual(body["model"] as? String,"speech-02-hd")
        let voice=try XCTUnwrap(body["voice_setting"] as? [String:Any])
        XCTAssertEqual(voice["voice_id"] as? String,"Japanese_IntellectualSenior")
        XCTAssertEqual(body["language_boost"] as? String,"Japanese")
    }
    func testRejectsUnknownPreset() {
        XCTAssertThrowsError(try MiniMaxSpeech.request(["key":"test-key","region":"cn","text":"こんにちは","voice":"not-a-configured-preset"]))
    }
    func testDefaultVoiceMatchesLoadIntellectualSenior() throws {
        let request=try MiniMaxSpeech.request(["key":"test-key","text":"こんにちは"])
        let body=try XCTUnwrap(request.httpBody.flatMap{try JSONSerialization.jsonObject(with:$0) as? [String:Any]})
        let voice=try XCTUnwrap(body["voice_setting"] as? [String:Any])
        XCTAssertEqual(voice["voice_id"] as? String,"Japanese_IntellectualSenior")
    }
}
