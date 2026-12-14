import Foundation

enum HTTPClient {
    static func request(url: String, method: String, headers: [String:String], body: Data?, completion: @escaping (Result<[String:Any],Error>)->Void) -> URLSessionDataTask? {
        guard let target=URL(string:url),["https","http"].contains(target.scheme?.lowercased() ?? ""),target.host != nil,["GET","POST","PUT","PATCH","DELETE","HEAD","OPTIONS"].contains(method.uppercased()) else {
            completion(.failure(NSError(domain:"EmptyBox.HTTP",code:1,userInfo:[NSLocalizedDescriptionKey:"无效 HTTP 地址或方法"])));return nil
        }
        var req=URLRequest(url:target,timeoutInterval:180);req.httpMethod=method.uppercased();req.httpBody=body
        for (key,value) in headers{req.setValue(value,forHTTPHeaderField:key)}
        let task=URLSession.shared.dataTask(with:req){data,response,error in
            if let error=error{completion(.failure(error));return}
            guard let http=response as? HTTPURLResponse else{completion(.failure(NSError(domain:"EmptyBox.HTTP",code:2,userInfo:[NSLocalizedDescriptionKey:"没有 HTTP 响应"])));return}
            let bytes=data ?? Data();var values:[String:String]=[:]
            for(key,value)in http.allHeaderFields{values[String(describing:key)]=String(describing:value)}
            completion(.success(["status":http.statusCode,"headers":values,"bodyBase64":bytes.base64EncodedString(),"text":String(data:bytes,encoding:.utf8) ?? ""]))
        };task.resume();return task
    }
    static func post(url: String, headers: [String: String], body: String, completion: @escaping (Result<[String: Any], Error>) -> Void) -> URLSessionDataTask? {
        guard let target = URL(string: url), ["https", "http"].contains(target.scheme?.lowercased() ?? ""), target.host != nil else {
            completion(.failure(NSError(domain: "EmptyBox.HTTP", code: 1, userInfo: [NSLocalizedDescriptionKey: "接口地址必须是完整的 HTTP 或 HTTPS 地址"])))
            return nil
        }
        var request = URLRequest(url: target, timeoutInterval: 180)
        request.httpMethod = "POST"
        request.httpBody = body.data(using: .utf8)
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        for (key, value) in headers { request.setValue(value, forHTTPHeaderField: key) }
        let task = URLSession.shared.dataTask(with: request) { data, response, error in
            if let error = error { completion(.failure(error)); return }
            guard let response = response as? HTTPURLResponse else {
                completion(.failure(NSError(domain: "EmptyBox.HTTP", code: 2, userInfo: [NSLocalizedDescriptionKey: "没有 HTTP 响应"])))
                return
            }
            let bytes = data ?? Data()
            completion(.success(["status": response.statusCode, "text": String(data: bytes, encoding: .utf8) ?? ""]))
        }
        task.resume()
        return task
    }
}
