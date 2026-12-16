import XCTest
import WebKit
import UIKit
@testable import EmptyBox

final class MizuhitoTests:XCTestCase {
    private var root:URL { Bundle.main.resourceURL!.appendingPathComponent("Web") }
    func testApplicationIsIndependentAndVersionOne() {
        XCTAssertEqual(Bundle.main.bundleIdentifier,"com.lily.mizuhito.companion")
        XCTAssertEqual(Bundle.main.object(forInfoDictionaryKey:"CFBundleShortVersionString") as? String,"1.0")
        XCTAssertEqual(Bundle.main.object(forInfoDictionaryKey:"CFBundleVersion") as? String,"40")
    }
    func testBundledSingleCharacterAndOriginalAssets()throws {
        let html=try String(contentsOf:root.appendingPathComponent("index.html"),encoding:.utf8)
        XCTAssertFalse(html.contains("three-person"));XCTAssertFalse(html.contains("data-route=\"group\""))
        let data=try Data(contentsOf:root.appendingPathComponent("GamePrivate/manifest.json"))
        let manifest=try XCTUnwrap(JSONSerialization.jsonObject(with:data) as? [String:Any])
        let items=try XCTUnwrap(manifest["items"] as? [[String:Any]])
        XCTAssertEqual(items.count,522)
        XCTAssertEqual(items.filter{$0["kind"] as? String == "mouth_frame"}.count,112)
        XCTAssertEqual(items.filter{$0["kind"] as? String == "cg"}.count,39)
        XCTAssertTrue(FileManager.default.fileExists(atPath:root.appendingPathComponent("GamePrivate/portraits/mizuhito.png").path))
        for item in items {let path=try XCTUnwrap(item["path"] as? String);XCTAssertTrue(FileManager.default.fileExists(atPath:root.appendingPathComponent("GamePrivate/"+path).path))}
    }
    func testNativeMusicPauseResumeReusesPosition()throws {
        let service=BackgroundMusicService()
        _=try service.play(file:"bgm_001.m4a",volume:0.1)
        _=try service.command(["command":"seek","time":1.0]);service.pause()
        let before=try XCTUnwrap(service.snapshot["elapsed"] as? Double)
        _=try service.play(file:"bgm_001.m4a",volume:0.1)
        XCTAssertGreaterThanOrEqual(try XCTUnwrap(service.snapshot["elapsed"] as? Double),before-0.1);service.stop()
    }
    func testMusicRejectsPathsOutsidePrivateMusicFolder() {
        XCTAssertThrowsError(try BackgroundMusicService.bundledURL(file:"../voice/mizuhito0001.m4a"))
        XCTAssertThrowsError(try BackgroundMusicService.bundledURL(file:"https://example.invalid/music.m4a"))
        XCTAssertThrowsError(try BackgroundMusicService.bundledURL(file:"bgm_001.mp3"))
    }
    @MainActor func testWebViewMigrationAndOutfitSceneResources()async throws {
        let controller=WebViewController(companionRoute:"chat-mizuhito",ephemeral:true)
        let host=UIWindow(frame:CGRect(x:0,y:0,width:390,height:844));host.rootViewController=controller;host.makeKeyAndVisible();controller.loadViewIfNeeded()
        defer{host.isHidden=true;controller.stopCompanionPlayback()}
        for _ in 0..<150 {if (try? await controller.webView.evaluateJavaScript("!!window.CompanionFeatures")) as? Bool == true {break};try await Task.sleep(nanoseconds:100_000_000)}
        let result=try await controller.webView.evaluateJavaScript("(()=>{const f=CompanionFeatures;return {current:f.state.current,characters:Object.keys(f.state.chats),original:MizuhitoGame.voices.length,outfits:MizuhitoGame.outfits.length,scenes:MizuhitoGame.scenes.length};})()") as? [String:Any]
        XCTAssertEqual(result?["current"] as? String,"mizuhito");XCTAssertEqual(result?["original"] as? Int,291);XCTAssertEqual(result?["outfits"] as? Int,4);XCTAssertEqual(result?["scenes"] as? Int,6)
    }
}
