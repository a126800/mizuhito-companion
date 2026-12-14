import XCTest
import WebKit
import UIKit
@testable import EmptyBox

final class DurableStateTests:XCTestCase {
    private var folder:URL!
    override func setUpWithError()throws {folder=FileManager.default.temporaryDirectory.appendingPathComponent("state-"+UUID().uuidString)}
    override func tearDownWithError()throws {if FileManager.default.fileExists(atPath:folder.path){try FileManager.default.removeItem(at:folder)}}
    func testLargeStateSurvivesFreshStoreAndRejectsStaleWriter()throws {
        let store=DurableStateStore(directory:folder)
        let value=String(data:try JSONSerialization.data(withJSONObject:["chats":["mizuhito":[["text":String(repeating:"原聊天",count:900_000)]]],"memories":["mizuhito":(0..<450).map{["t":"记忆\($0)"]}]]),encoding:.utf8)!
        let saved=try store.write(value,expectedRevision:"empty")
        XCTAssertGreaterThan(value.utf8.count,5_000_000)
        XCTAssertEqual(try DurableStateStore(directory:folder).read().value,value)
        XCTAssertThrowsError(try store.write("{}",expectedRevision:"empty"))
        XCTAssertEqual(try store.read().revision,saved.revision)
    }
    func testCorruptPrimaryRestoresVerifiedPreviousAndNeverCopiesBadBytesToBackup()throws {
        let store=DurableStateStore(directory:folder)
        let first=try store.write(#"{"chats":{"mizuhito":[{"text":"old"}]}}"#,expectedRevision:"empty")
        _=try store.write(#"{"chats":{"mizuhito":[{"text":"new"}]}}"#,expectedRevision:first.revision)
        try Data("truncated".utf8).write(to:folder.appendingPathComponent("daily-v3.json"))
        let recovered=try store.read();XCTAssertTrue(recovered.recovered);XCTAssertEqual(recovered.value,first.value)
        let repaired=try store.write(recovered.value!,expectedRevision:recovered.revision)
        XCTAssertFalse(repaired.recovered);XCTAssertEqual(try store.read().value,first.value)
    }
    func testNoValidCopiesPreventsDefaultOverwriteAndMalformedWritePreservesGoodState()throws {
        let store=DurableStateStore(directory:folder)
        let first=try store.write(#"{"chats":{"mizuhito":[{"text":"keep"}]}}"#,expectedRevision:"empty")
        XCTAssertThrowsError(try store.write("invalid",expectedRevision:first.revision))
        XCTAssertEqual(try store.read().value,first.value)
        for file in try FileManager.default.contentsOfDirectory(at:folder,includingPropertiesForKeys:nil) {try Data("broken".utf8).write(to:file)}
        XCTAssertThrowsError(try store.read());XCTAssertThrowsError(try store.write("{}",expectedRevision:first.revision))
        XCTAssertEqual(try String(contentsOf:folder.appendingPathComponent("daily-v3.json")),"broken")
    }
    @MainActor func testActualWKWebViewNativePersistenceAndRecreatedController()async throws {
        let store=DurableStateStore(directory:folder)
        let scene=try XCTUnwrap(UIApplication.shared.connectedScenes.compactMap{$0 as? UIWindowScene}.first)
        let previousKey=scene.windows.first(where:{$0.isKeyWindow})
        let host=UIWindow(windowScene:scene)
        defer{host.isHidden=true;host.rootViewController=nil;previousKey?.makeKeyAndVisible()}
        var controller=WebViewController(ephemeral:true,stateStore:store)
        host.rootViewController=controller;host.makeKeyAndVisible();controller.loadViewIfNeeded()
        for _ in 0..<100 {if (try? await controller.webView.evaluateJavaScript("typeof Store==='object'")) as? Bool == true {break};try await Task.sleep(nanoseconds:100_000_000)}
        let result=try await controller.webView.evaluateJavaScript("(()=>{Store.saveSettings({homeVideos:false,proactive:false});Store.state.storageFixture='x'.repeat(6_000_000);Store.push('mizuhito',{role:'user',text:'必须落盘的记录',ts:17});return {native:EmptyBoxPersistence.snapshot().native,count:Store.chat('mizuhito').length,saved:Store.flush()};})()") as? [String:Any]
        XCTAssertEqual(result?["native"] as? Bool,true);XCTAssertEqual(result?["saved"] as? Bool,true)
        let persisted=try XCTUnwrap(try store.read().value);XCTAssertTrue(persisted.contains("必须落盘的记录"));XCTAssertGreaterThan(persisted.utf8.count,6_000_000)
        controller=WebViewController(ephemeral:true,stateStore:store);host.rootViewController=controller;controller.loadViewIfNeeded()
        for _ in 0..<100 {if (try? await controller.webView.evaluateJavaScript("typeof Store==='object'")) as? Bool == true {break};try await Task.sleep(nanoseconds:100_000_000)}
        let restored=try await controller.webView.evaluateJavaScript("({text:Store.chat('mizuhito').at(-1).text,bytes:Store.state.storageFixture.length})") as? [String:Any]
        XCTAssertEqual(restored?["text"] as? String,"必须落盘的记录");XCTAssertEqual(restored?["bytes"] as? Int,6_000_000)
    }
}
