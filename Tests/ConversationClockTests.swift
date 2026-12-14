import XCTest
@testable import EmptyBox

final class ConversationClockTests: XCTestCase {
    private func date(_ value: String) -> Date { ISO8601DateFormatter().date(from: value)! }

    func testMorningUsesDeviceZoneAndExplicit24HourTime() {
        let prompt = ConversationClock.context(at: date("2026-12-04T03:05:00Z"), timeZone: TimeZone(identifier: "Asia/Shanghai")!)
        for text in ["2026-12-04", "星期五", "11:05", "上午", "Asia/Shanghai", "UTC+08:00", "历史"] {
            XCTAssertTrue(prompt.contains(text), text)
        }
    }

    func testDayBoundaryAndHalfHourOffsets() {
        let instant = date("2026-12-04T18:35:00Z")
        let china = ConversationClock.context(at: instant, timeZone: TimeZone(identifier: "Asia/Shanghai")!)
        XCTAssertTrue(china.contains("2026-12-05"))
        XCTAssertTrue(china.contains("02:35"))
        XCTAssertTrue(china.contains("凌晨"))
        let india = ConversationClock.context(at: instant, timeZone: TimeZone(identifier: "Asia/Kolkata")!)
        XCTAssertTrue(india.contains("00:05"))
        XCTAssertTrue(india.contains("UTC+05:30"))
    }

    func testDaylightSavingOffsetComesFromRequestDate() {
        let zone = TimeZone(identifier: "America/New_York")!
        let first = ConversationClock.context(at: date("2026-11-01T05:30:00Z"), timeZone: zone)
        let second = ConversationClock.context(at: date("2026-11-01T06:30:00Z"), timeZone: zone)
        XCTAssertTrue(first.contains("01:30"))
        XCTAssertTrue(second.contains("01:30"))
        XCTAssertTrue(first.contains("UTC-04:00"))
        XCTAssertTrue(second.contains("UTC-05:00"))
    }
}
