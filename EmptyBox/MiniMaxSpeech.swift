import Foundation

/// Provider-specific validation stays out of the view controller and is covered by XCTest.
enum MiniMaxSpeech {
    static let voices:Set<String>=["Japanese_GentleButler","Japanese_IntellectualSenior","Japanese_SportyStudent","Japanese_InnocentBoy"]
    static func failure(_ message:String)->NSError{NSError(domain:"EmptyBox.MiniMax",code:1,userInfo:[NSLocalizedDescriptionKey:message])}
    static func request(_ args:[String:Any])throws->URLRequest{
        var key=(args["key"] as? String ?? "").trimmingCharacters(in:.whitespacesAndNewlines)
        if key.lowercased().hasPrefix("bearer "){key=String(key.dropFirst(7)).trimmingCharacters(in:.whitespacesAndNewlines)}
        key=key.trimmingCharacters(in:CharacterSet(charactersIn:"\"'"))
        guard !key.isEmpty,!key.unicodeScalars.contains(where:{CharacterSet.controlCharacters.contains($0)}) else{throw failure("请在设置填写完整的 MiniMax API Key")}
        let region=args["region"] as? String ?? "cn"
        guard ["cn","global"].contains(region) else{throw failure("MiniMax 服务区域无效，请重新选择")}
        let text=(args["text"] as? String ?? "").trimmingCharacters(in:.whitespacesAndNewlines)
        guard !text.isEmpty,text.count<=10_000 else{throw failure("配音内容为空或过长，请缩短后重试")}
        let voice=args["voice"] as? String ?? "Japanese_IntellectualSenior"
        guard voices.contains(voice) else{throw failure("配音角色无效，请重新选择角色")}
        let host=region == "global" ? "api.minimax.io":"api.minimaxi.com"
        var request=URLRequest(url:URL(string:"https://"+host+"/v1/t2a_v2")!,timeoutInterval:120)
        request.httpMethod="POST";request.setValue("Bearer "+key,forHTTPHeaderField:"Authorization")
        request.setValue("application/json",forHTTPHeaderField:"Content-Type")
        request.setValue("application/json",forHTTPHeaderField:"Accept")
        let speed=min(2,max(0.5,args["speed"] as? Double ?? 0.95))
        let body:[String:Any]=["model":"speech-02-hd","text":text,"stream":false,"output_format":"hex",
            "voice_setting":["voice_id":voice,"speed":speed,"vol":1,"pitch":0],
            "audio_setting":["sample_rate":44100,"bitrate":256000,"format":"mp3","channel":1],"language_boost":"Japanese"]
        request.httpBody=try JSONSerialization.data(withJSONObject:body);return request
    }
    static func audio(_ data:Data,status:Int)throws->Data{
        let payload=(try? JSONSerialization.jsonObject(with:data)) as? [String:Any]
        let base=payload?["base_resp"] as? [String:Any],code=(base?["status_code"] as? NSNumber)?.intValue ?? 0
        if status == 401 || status == 403 || code == 1004 || code == 2049 {
            throw failure("MiniMax 鉴权失败（\(status)/\(code)）。请检查开放平台 API Key 与服务区域是否匹配；模型 Key 不能用于配音。")
        }
        guard (200...299).contains(status),code == 0 else{
            if code == 1008 || status == 402{throw failure("MiniMax 配音额度不足，请检查该账户的语音余额")}
            if status == 429 || code == 1002{throw failure("MiniMax 请求过于频繁，请稍后重试")}
            let message=String((base?["status_msg"] as? String ?? "服务返回错误").prefix(180))
            throw failure("MiniMax 配音失败（HTTP \(status)，代码 \(code)）：\(message)")
        }
        guard let hex=(payload?["data"] as? [String:Any])?["audio"] as? String,!hex.isEmpty else{throw failure("MiniMax 未返回音频，请检查模型和账户语音权限")}
        guard hex.count % 2 == 0,hex.count<=40_000_000 else{throw failure("MiniMax 音频数据长度无效")}
        let chars=Array(hex.utf8);var bytes=Data();bytes.reserveCapacity(chars.count/2)
        func nibble(_ c:UInt8)->UInt8?{switch c{case 48...57:return c-48;case 65...70:return c-55;case 97...102:return c-87;default:return nil}}
        for i in stride(from:0,to:chars.count,by:2){guard let a=nibble(chars[i]),let b=nibble(chars[i+1]) else{throw failure("MiniMax 音频编码无效，请重新生成")};bytes.append(a*16+b)}
        return bytes
    }
}
