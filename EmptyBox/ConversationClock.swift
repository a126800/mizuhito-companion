import Foundation

/// Background prompts must use execution time, never a time saved with the persona.
enum ConversationClock {
    static func context(at date: Date = Date(), timeZone: TimeZone = .current) -> String {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = timeZone
        let hour = calendar.component(.hour, from: date)
        let period: String
        switch hour {
        case 0..<6: period = "凌晨"
        case 6..<12: period = "上午"
        case 12..<13: period = "中午"
        case 13..<18: period = "下午"
        case 18..<23: period = "晚上"
        default: period = "深夜"
        }
        let formatter = DateFormatter()
        formatter.calendar = calendar
        formatter.locale = Locale(identifier: "zh_CN")
        formatter.timeZone = timeZone
        formatter.dateFormat = "yyyy-MM-dd EEEE HH:mm"
        let minutes = timeZone.secondsFromGMT(for: date) / 60
        let offset = String(format: "UTC%@%02d:%02d", minutes >= 0 ? "+" : "-", abs(minutes) / 60, abs(minutes) % 60)
        return "\n【唯一当前时间基准｜设备本地时间】\(formatter.string(from: date))（24小时制，\(period)；\(timeZone.identifier)，\(offset)）。这是本次请求时手机提供的真实日期和时间，适用于所有角色。当前几点、今天日期和时段必须以此为准；聊天历史、长期记忆、角色设定、剧情和以前报错的时间都不是现在，不得据此另猜时刻或假设角色有不同时区。用户没有问时间时不必主动报时；虚构场景时间不得当成手机当前时间。"
    }
}
