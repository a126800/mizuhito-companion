import Foundation
import UserNotifications

enum NotificationService {
    static func scheduledDate(_ raw:Any?)->Date?{
        if let value=raw as? String{
            let formatter=ISO8601DateFormatter();formatter.formatOptions=[.withInternetDateTime,.withFractionalSeconds]
            return formatter.date(from:value) ?? ISO8601DateFormatter().date(from:value)
        }
        if let value=raw as? Date,value.timeIntervalSince1970.isFinite{return value}
        return nil
    }
    static func cancelAutomatic(){
        let center=UNUserNotificationCenter.current()
        center.getPendingNotificationRequests{items in center.removePendingNotificationRequests(withIdentifiers:items.filter{$0.identifier.hasPrefix("emptybox.")}.map{$0.identifier})}
        center.getDeliveredNotifications{items in center.removeDeliveredNotifications(withIdentifiers:items.filter{$0.request.identifier.hasPrefix("emptybox.")}.map{$0.request.identifier})}
    }
    static func migrateInvalidHolidaySchedules(){
        guard !UserDefaults.standard.bool(forKey:"emptybox.notification-date-fix.222") else{return}
        let ids=[7100,7101,7102,7200,7201,7202].map{"emptybox.special.\($0)"}
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers:ids)
        UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers:ids)
        UserDefaults.standard.set(true,forKey:"emptybox.notification-date-fix.222")
    }
    static func schedule(_ items:[[String:Any]],completion:@escaping(String?)->Void){
        authorization{allowed in
            guard allowed else{completion("通知权限未允许");return}
            let group=DispatchGroup();let lock=NSLock();var failure:String?
            for item in items.prefix(60){
                let content=UNMutableNotificationContent();content.title=item["title"] as? String ?? "瑞人伴侣";content.body=item["body"] as? String ?? "";content.sound = .default
                if let extra=item["extra"] as? [String:Any]{content.userInfo=extra}
                let schedule=item["schedule"] as? [String:Any] ?? [:]
                guard let date=scheduledDate(schedule["at"]),date.timeIntervalSinceNow>0 else{failure="通知日期无效或已过期，未发送通知";continue}
                let seconds=max(1,date.timeIntervalSinceNow)
                let id="emptybox.special."+String(describing:item["id"] ?? UUID().uuidString)
                group.enter();UNUserNotificationCenter.current().add(UNNotificationRequest(identifier:id,content:content,trigger:UNTimeIntervalNotificationTrigger(timeInterval:seconds,repeats:false))){error in
                    if let error=error{lock.lock();failure=error.localizedDescription;lock.unlock()};group.leave()
                }
            }
            group.notify(queue:.main){completion(failure)}
        }
    }
    static func authorization(_ completion: @escaping (Bool) -> Void) {
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            completion([.authorized, .provisional, .ephemeral].contains(settings.authorizationStatus))
        }
    }

    static func request(_ completion: @escaping (Bool, String?) -> Void) {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { granted, error in
            if granted { scheduleDaily() }
            completion(granted, error?.localizedDescription)
        }
    }

    static func scheduleDaily() {
        let content = UNMutableNotificationContent()
        content.title = "瑞人伴侣 · 日常"
        content.body = "他还在等你。今天要不要去见一面？"
        content.sound = .default
        var date = DateComponents(); date.hour = 20; date.minute = 0
        let request = UNNotificationRequest(identifier: "emptybox.daily", content: content, trigger: UNCalendarNotificationTrigger(dateMatching: date, repeats: true))
        UNUserNotificationCenter.current().add(request)
    }

    static func test(_ completion: @escaping (String?) -> Void) {
        let content = UNMutableNotificationContent()
        content.title = "瑞人"
        content.body = "这是一条测试消息。看到它就说明通知是通的。"
        content.sound = .default
        UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: "emptybox.test", content: content, trigger: UNTimeIntervalNotificationTrigger(timeInterval: 3, repeats: false))) { error in
            completion(error?.localizedDescription)
        }
    }

    static func postMessage(_ text: String, character:String? = nil) {
        let content = UNMutableNotificationContent()
        content.title = "野宫瑞人"; content.body = text; content.sound = .default
        if let character=character{content.userInfo=["character":character]}
        UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: "emptybox.message." + UUID().uuidString, content: content, trigger: nil))
    }
}
