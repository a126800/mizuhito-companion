import XCTest
@testable import EmptyBox

final class ModelEndpointTests:XCTestCase {
    func testRootVersionedAndFullRelayURLsHaveExactlyOneEndpoint(){
        for base in ["https://relay.example","https://relay.example/","https://relay.example/v1","https://relay.example/v1/","https://relay.example/v1/chat/completions","https://relay.example/chat/completions"]{
            XCTAssertEqual(ModelEndpoint.url(base),"https://relay.example/v1/chat/completions")
            XCTAssertEqual(ModelEndpoint.url(base,resource:"models"),"https://relay.example/v1/models")
        }
        XCTAssertEqual(ModelEndpoint.url("https://relay.example/proxy/v2/chat/completions"),"https://relay.example/proxy/v2/chat/completions")
        XCTAssertEqual(ModelEndpoint.url("https://relay.example/v1/models?group=test"),"https://relay.example/v1/chat/completions?group=test")
        XCTAssertNil(ModelEndpoint.url("file:///tmp/config"))
        XCTAssertNil(ModelEndpoint.url("https://user:secret@relay.example"))
    }
}
