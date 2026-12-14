import Foundation

enum ModelEndpoint {
    static func url(_ raw:String,resource:String="chat/completions")->String?{
        guard var parts=URLComponents(string:raw.trimmingCharacters(in:.whitespacesAndNewlines)),["http","https"].contains(parts.scheme?.lowercased() ?? ""),parts.host != nil,parts.user == nil,parts.password == nil else{return nil}
        var path=parts.path
        while path.hasSuffix("/"){path.removeLast()}
        for ending in ["/chat/completions","/models"] where path.lowercased().hasSuffix(ending){path=String(path.dropLast(ending.count));break}
        if path.isEmpty{path="/v1"}
        parts.path=path+"/"+resource;parts.fragment=nil;return parts.url?.absoluteString
    }
}
