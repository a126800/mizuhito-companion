import Foundation
import MediaPlayer
import AVFoundation

final class MediaPlaybackService: NSObject, AVAudioPlayerDelegate {
    private var targets:[(MPRemoteCommand,Any)]=[]
    var control:((String)->Void)?
    var progress:(([String:Any])->Void)?
    private var player:AVAudioPlayer?
    private var streaming:AVPlayer?
    private var observation:NSKeyValueObservation?
    private var streamEnd:NSObjectProtocol?
    private var streamCompletion:((String?)->Void)?
    private var streamTimeout:Timer?
    private var streamLoop=false
    private var timer:Timer?
    private var sceneObserver:NSObjectProtocol?
    private var sceneDucked=false
    override init(){
        super.init()
        sceneObserver=NotificationCenter.default.addObserver(forName:AudioPlaybackSession.sceneSpeechChanged,object:nil,queue:.main){[weak self] note in
            guard let self=self else{return};self.sceneDucked=note.userInfo?["active"] as? Bool ?? false
            self.player?.volume=self.sceneDucked ? 0.2:1;self.streaming?.volume=self.sceneDucked ? 0.2:1
        }
        let center=MPRemoteCommandCenter.shared()
        for(command,name)in [(center.playCommand,"play"),(center.pauseCommand,"pause"),(center.togglePlayPauseCommand,"toggle"),(center.nextTrackCommand,"next"),(center.previousTrackCommand,"previous")]{
            let target=command.addTarget{[weak self]_ in DispatchQueue.main.async{self?.control?(name)};return .success}
            targets.append((command,target))
        }
    }
    func loadMusic(_ data:Data)throws->[String:Any]{
        stopStream();timer?.invalidate();player?.stop()
        let item=try AVAudioPlayer(data:data);item.delegate=self
        guard item.prepareToPlay() else{throw NSError(domain:"EmptyBox.Media",code:1,userInfo:[NSLocalizedDescriptionKey:"音频格式无法解码"])}
        player=item;item.volume=sceneDucked ? 0.2:1
        timer=Timer.scheduledTimer(withTimeInterval:0.3,repeats:true){[weak self]_ in self?.publish()}
        publish();return["duration":item.duration,"bytes":data.count]
    }
    func stream(url:URL,title:String,completion:@escaping(String?)->Void){
        clear();streamCompletion=completion
        let item=AVPlayerItem(url:url)
        let av=AVPlayer(playerItem:item);streaming=av;av.volume=sceneDucked ? 0.2:1
        observation=item.observe(\.status,options:[.new,.initial]){[weak self]item,_ in
            DispatchQueue.main.async{
                guard let self=self,self.streaming?.currentItem === item else{return}
                if item.status == .readyToPlay{
                    self.streamTimeout?.invalidate();self.streamTimeout=nil
                    do{try AudioPlaybackSession.activate();av.play()
                        let callback=self.streamCompletion;self.streamCompletion=nil;callback?(nil)
                        try self.update(["title":title,"playing":true,"duration":item.duration.seconds.isFinite ? item.duration.seconds:0])
                    }catch{let callback=self.streamCompletion;self.streamCompletion=nil;callback?(error.localizedDescription)}
                }else if item.status == .failed{
                    let message=item.error?.localizedDescription ?? "网易云音频加载失败"
                    let callback=self.streamCompletion;self.streamCompletion=nil;callback?(message);self.progress?(["event":"error","error":message,"paused":true])
                }
            }
        }
        streamEnd=NotificationCenter.default.addObserver(forName:.AVPlayerItemDidPlayToEndTime,object:item,queue:.main){[weak self]_ in
            guard let self=self else{return}
            if self.streamLoop{self.streaming?.seek(to:.zero);self.streaming?.play()}
            else{self.publish(event:"ended")}
        }
        streamTimeout=Timer.scheduledTimer(withTimeInterval:40,repeats:false){[weak self]_ in
            guard let self=self,let callback=self.streamCompletion else{return};self.streamCompletion=nil;self.stopStream();callback("网易云音频加载超时，请重试")
        }
        timer=Timer.scheduledTimer(withTimeInterval:0.3,repeats:true){[weak self]_ in self?.publish()}
    }
    private func stopStream(){
        streaming?.pause();streaming=nil;observation=nil;streamTimeout?.invalidate();streamTimeout=nil
        if let token=streamEnd{NotificationCenter.default.removeObserver(token)};streamEnd=nil
        if let callback=streamCompletion{streamCompletion=nil;callback("音频加载已取消")}
    }
    func command(_ values:[String:Any])throws{
        if let stream=streaming{
            switch values["command"] as? String ?? ""{
            case "play":try AudioPlaybackSession.activate();stream.play()
            case "pause":stream.pause()
            case "seek":let time=max(0,values["time"] as? Double ?? 0);stream.seek(to:CMTime(seconds:time,preferredTimescale:600))
            case "loop":streamLoop=values["enabled"] as? Bool ?? false
            default:break
            };publish();return
        }
        guard let player=player else{throw NSError(domain:"EmptyBox.Media",code:2,userInfo:[NSLocalizedDescriptionKey:"尚未导入可播放的音频"])}
        switch values["command"] as? String ?? ""{
        case "play":try AudioPlaybackSession.activate();player.play()
        case "pause":player.pause()
        case "seek":player.currentTime=min(player.duration,max(0,values["time"] as? Double ?? 0))
        case "loop":player.numberOfLoops=(values["enabled"] as? Bool ?? false) ? -1 : 0
        default:break
        };publish()
    }
    private func publish(event:String="timeupdate"){
        if let stream=streaming{
            let d=stream.currentItem?.duration.seconds ?? 0,elapsed=stream.currentTime().seconds
            progress?(["elapsed":elapsed.isFinite ? elapsed:0,"duration":d.isFinite ? d:0,"paused":stream.rate==0,"event":event]);return
        }
        guard let p=player else{return}
        progress?(["elapsed":p.currentTime,"duration":p.duration,"paused":!p.isPlaying,"event":event])
    }
    func audioPlayerDidFinishPlaying(_ player:AVAudioPlayer,successfully flag:Bool){publish(event:"ended")}
    func update(_ values:[String:Any])throws{
        // Metadata can arrive several times a second from WKWebView.
        // Reconfiguring AVAudioSession here interrupts WebKit's active media process.
        MPNowPlayingInfoCenter.default().nowPlayingInfo=[MPMediaItemPropertyTitle:values["title"] as? String ?? "一起听歌",MPMediaItemPropertyArtist:values["character"] as? String ?? "空盒子",MPMediaItemPropertyPlaybackDuration:values["duration"] as? Double ?? 0,MPNowPlayingInfoPropertyElapsedPlaybackTime:values["elapsed"] as? Double ?? 0,MPNowPlayingInfoPropertyPlaybackRate:(values["playing"] as? Bool ?? false) ? 1.0 : 0.0]
    }
    func clear(){stopStream();timer?.invalidate();timer=nil;player?.stop();player=nil;MPNowPlayingInfoCenter.default().nowPlayingInfo=nil}
    deinit{if let observer=sceneObserver{NotificationCenter.default.removeObserver(observer)};timer?.invalidate();streamTimeout?.invalidate();streaming?.pause();if let token=streamEnd{NotificationCenter.default.removeObserver(token)};for(command,target)in targets{command.removeTarget(target)}}
}
