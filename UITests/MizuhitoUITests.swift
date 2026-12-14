import XCTest
final class MizuhitoUITests:XCTestCase {
    @MainActor func testSinglePersonaHomeAndSettings(){
        let app=XCUIApplication();app.launch()
        let name=app.webViews.textFields["例如：me"].firstMatch
        if name.waitForExistence(timeout:8){name.tap();name.typeText("测试");app.webViews.buttons["下一步"].firstMatch.tap()}
        XCTAssertTrue(app.webViews.buttons["与野宫瑞人聊天"].firstMatch.waitForExistence(timeout:15))
        XCTAssertFalse(app.webViews.buttons["三人群聊"].exists);XCTAssertFalse(app.webViews.buttons["三人修罗场 横屏"].exists)
        app.webViews.buttons["设置"].firstMatch.tap();XCTAssertTrue(app.webViews.staticTexts["个人资料与称呼"].firstMatch.waitForExistence(timeout:5))
    }
}
