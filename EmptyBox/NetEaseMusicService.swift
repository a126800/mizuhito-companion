import Foundation
import WebKit

private final class NetEaseRedirectGuard:NSObject,URLSessionTaskDelegate {
    func urlSession(_ session:URLSession,task:URLSessionTask,willPerformHTTPRedirection response:HTTPURLResponse,newRequest request:URLRequest,completionHandler:@escaping(URLRequest?)->Void){
        // Authentication cookies must never follow an API redirect to another host.
        completionHandler(request.url?.scheme == "https" && request.url?.host == "music.163.com" ? request:nil)
    }
}

/// Cookie values stay in WKHTTPCookieStore and never cross the JavaScript bridge.
final class NetEaseMusicService {
    static let shared=NetEaseMusicService()
    private let session:URLSession
    private let cookies:((@escaping([HTTPCookie])->Void)->Void)
    private var generation=0
    init(session:URLSession?=nil,cookies:@escaping((@escaping([HTTPCookie])->Void)->Void)={WKWebsiteDataStore.default().httpCookieStore.getAllCookies($0)}){
        let config=URLSessionConfiguration.ephemeral;config.httpShouldSetCookies=false;config.timeoutIntervalForRequest=30
        self.session=session ?? URLSession(configuration:config,delegate:NetEaseRedirectGuard(),delegateQueue:nil);self.cookies=cookies
    }
    static func isMusicCookie(_ cookie:HTTPCookie)->Bool{
        let domain=cookie.domain.lowercased()
        return (domain == "music.163.com" || domain.hasSuffix(".music.163.com") || (domain == ".163.com" && ["MUSIC_U","MUSIC_A","__csrf","NMTID"].contains(cookie.name))) && (cookie.expiresDate == nil || cookie.expiresDate!>Date())
    }
    enum MusicError:LocalizedError {
        case message(String)
        var errorDescription:String?{if case let .message(value)=self{return value};return nil}
    }
    static func song(_ raw:[String:Any])->[String:Any]?{
        guard let id=raw["id"] as? NSNumber,let name=raw["name"] as? String else{return nil}
        let artists=(raw["ar"] ?? raw["artists"]) as? [[String:Any]] ?? []
        let album=(raw["al"] ?? raw["album"]) as? [String:Any] ?? [:]
        let picture=(album["picUrl"] as? String ?? "").replacingOccurrences(of:"http://",with:"https://")
        return ["id":id.stringValue,"name":name,"artist":artists.compactMap{$0["name"] as? String}.joined(separator:" / "),"album":album["name"] as? String ?? "","cover":picture,"duration":((raw["dt"] ?? raw["duration"]) as? NSNumber)?.doubleValue ?? 0,"source":"netease"]
    }
    static func likedPlaylist(_ playlists:[[String:Any]],user:String)->[String:Any]?{
        playlists.first{($0["specialType"] as? NSNumber)?.intValue == 5 && ($0["userId"] as? NSNumber)?.stringValue == user}
    }
    private func call(_ path:String,_ query:[String:String]=[:],completion:@escaping(Result<[String:Any],Error>)->Void){
        DispatchQueue.main.async{
            let token=self.generation
            self.cookies{cookies in
                guard token == self.generation else{completion(.failure(MusicError.message("网易云操作已取消")));return}
                let matching=cookies.filter(Self.isMusicCookie)
                var parts=URLComponents(string:"https://music.163.com"+path)!
                parts.queryItems=query.sorted{$0.key<$1.key}.map{URLQueryItem(name:$0.key,value:$0.value)}
                var request=URLRequest(url:parts.url!);request.httpMethod="GET"
                request.setValue("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15",forHTTPHeaderField:"User-Agent")
                request.setValue("https://music.163.com/",forHTTPHeaderField:"Referer")
                if !matching.isEmpty{for(k,v)in HTTPCookie.requestHeaderFields(with:matching){request.setValue(v,forHTTPHeaderField:k)}}
                self.session.dataTask(with:request){data,response,error in
                    let result:Result<[String:Any],Error>
                    if let error=error{result = .failure(error)}
                    else if let response=response as? HTTPURLResponse,(200...299).contains(response.statusCode),let data=data,let value=(try? JSONSerialization.jsonObject(with:data)) as? [String:Any]{
                        let code=(value["code"] as? NSNumber)?.intValue ?? 200
                        if code == 200{result = .success(value)}
                        else if [301,302,401].contains(code){result = .failure(MusicError.message("网易云登录已失效，请重新登录"))}
                        else{result = .failure(MusicError.message("网易云返回错误（\(code)），请稍后重试"))}
                    }else{result = .failure(MusicError.message("网易云服务当前不可用，请检查网络后重试"))}
                    DispatchQueue.main.async{
                        guard token == self.generation else{completion(.failure(MusicError.message("网易云操作已取消")));return}
                        completion(result)
                    }
                }.resume()
            }
        }
    }
    func account(completion:@escaping(Result<[String:Any],Error>)->Void){
        call("/api/nuser/account/get"){result in
            completion(result.flatMap{value in
                guard let p=value["profile"] as? [String:Any],let uid=p["userId"] as? NSNumber else{return .failure(MusicError.message("尚未登录网易云，请先扫码或手机号登录"))}
                return .success(["userId":uid.stringValue,"nickname":p["nickname"] as? String ?? "网易云用户","avatar":p["avatarUrl"] as? String ?? ""])
            })
        }
    }
    func favorites(completion:@escaping(Result<[String:Any],Error>)->Void){
        account{result in
            switch result{
            case .failure(let error):completion(.failure(error))
            case .success(let account):
                self.playlists(user:account["userId"] as? String ?? "",offset:0,collected:[]){result in
                    switch result{
                    case .failure(let error):completion(.failure(error))
                    case .success(let lists):
                        guard let favorite=Self.likedPlaylist(lists,user:account["userId"] as? String ?? ""),let id=favorite["id"] as? NSNumber else{completion(.failure(MusicError.message("该账号未返回“我喜欢的音乐”歌单，请确认账号和歌单权限")));return}
                        self.call("/api/v6/playlist/detail",["id":id.stringValue,"n":"1000","s":"0"]){result in
                            switch result{
                            case .failure(let error):completion(.failure(error))
                            case .success(let value):
                                guard let list=value["playlist"] as? [String:Any] else{completion(.failure(MusicError.message("网易云未返回歌单详情")));return}
                                let ids=(list["trackIds"] as? [[String:Any]] ?? []).compactMap{($0["id"] as? NSNumber)?.stringValue}
                                let initial=(list["tracks"] as? [[String:Any]] ?? []).compactMap(Self.song)
                                let known=Set(initial.compactMap{$0["id"] as? String}),missing=ids.filter{!known.contains($0)}
                                self.songDetails(missing,offset:0,collected:initial){result in
                                    completion(result.map{songs in
                                        let lookup=Dictionary(songs.compactMap{s->(String,[String:Any])? in guard let id=s["id"] as? String else{return nil};return(id,s)},uniquingKeysWith:{$1})
                                        let sorted=ids.isEmpty ? songs:ids.compactMap{lookup[$0]}
                                        return["account":account,"playlistId":id.stringValue,"playlistName":list["name"] as? String ?? "我喜欢的音乐","tracks":sorted,"total":ids.isEmpty ? sorted.count:ids.count,"syncedAt":Date().timeIntervalSince1970*1000]
                                    })
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    private func playlists(user:String,offset:Int,collected:[[String:Any]],completion:@escaping(Result<[[String:Any]],Error>)->Void){
        call("/api/user/playlist",["uid":user,"offset":String(offset),"limit":"100"]){result in
            switch result{
            case .failure(let error):completion(.failure(error))
            case .success(let value):
                let page=value["playlist"] as? [[String:Any]] ?? [],all=collected+page
                if Self.likedPlaylist(all,user:user) != nil || value["more"] as? Bool != true || page.isEmpty{completion(.success(all))}
                else{self.playlists(user:user,offset:offset+page.count,collected:all,completion:completion)}
            }
        }
    }
    private func songDetails(_ ids:[String],offset:Int,collected:[[String:Any]],completion:@escaping(Result<[[String:Any]],Error>)->Void){
        guard offset<ids.count else{completion(.success(collected));return}
        let end=min(offset+100,ids.count),chunk=ids[offset..<end].joined(separator:",")
        call("/api/song/detail",["ids":"["+chunk+"]"]){result in
            switch result{case .failure(let error):completion(.failure(error));case .success(let value):self.songDetails(ids,offset:end,collected:collected+(value["songs"] as? [[String:Any]] ?? []).compactMap(Self.song),completion:completion)}
        }
    }
    func playable(id:String,completion:@escaping(Result<[String:Any],Error>)->Void){
        guard !id.isEmpty,id.allSatisfy({$0.isNumber}) else{completion(.failure(MusicError.message("歌曲编号无效")));return}
        call("/api/song/enhance/player/url",["ids":"["+id+"]","br":"128000"]){result in
            completion(result.flatMap{value in
                guard let row=(value["data"] as? [[String:Any]])?.first,let url=row["url"] as? String,!url.isEmpty,let target=URL(string:url),Self.allowedAudioURL(target) else{return .failure(MusicError.message("当前账号没有这首歌的可播放音源，可能受会员、版权或地区限制；可前往网易云播放"))}
                if row["freeTrialInfo"] is [String:Any]{return .failure(MusicError.message("网易云仅返回试听片段，未作为完整歌曲播放；可前往网易云确认权限"))}
                return .success(["url":url.replacingOccurrences(of:"http://",with:"https://"),"expires":row["expi"] as? NSNumber ?? 0])
            })
        }
    }
    static func allowedAudioURL(_ url:URL)->Bool{
        guard ["http","https"].contains(url.scheme?.lowercased() ?? ""),let host=url.host?.lowercased() else{return false}
        return host == "music.163.com" || host.hasSuffix(".music.163.com") || host == "music.126.net" || host.hasSuffix(".music.126.net") || host.hasSuffix(".music.127.net")
    }
    func logout(completion:@escaping()->Void){
        generation+=1
        session.getAllTasks{tasks in tasks.forEach{$0.cancel()}}
        WKWebsiteDataStore.default().httpCookieStore.getAllCookies{cookies in
            let group=DispatchGroup()
            for c in cookies where Self.isMusicCookie(c){group.enter();WKWebsiteDataStore.default().httpCookieStore.delete(c){group.leave()}}
            group.notify(queue:.main,execute:completion)
        }
    }
}
