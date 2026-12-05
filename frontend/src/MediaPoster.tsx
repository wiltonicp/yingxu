import {useState} from 'react';
import {Clapperboard} from 'lucide-react';
import {type Media,type Subscription} from './api';
import {StatusBadge} from './StatusBadge';

export function MediaPoster({media,iconOnly=false,decorative=false,src}:{media:Pick<Media,'title'|'poster'>;iconOnly?:boolean;decorative?:boolean;src?:string}){
 const [failed,setFailed]=useState(false);
 const image=src??(media.poster?'https://image.tmdb.org/t/p/w342'+media.poster:'');
 return <div className="poster">{image&&!failed?<img src={image} loading="lazy" decoding="async" alt={decorative?'':media.title} onError={()=>setFailed(true)}/>:<div className="poster-placeholder"><Clapperboard size={28} aria-hidden="true"/>{!iconOnly&&!decorative&&<small>{media.title}</small>}</div>}</div>;
}

export function SubscriptionCover({sub,decorative=false,showKind=true}:{sub:Subscription;decorative?:boolean;showKind?:boolean}){
 return <><MediaPoster media={sub.media} decorative={decorative}/><div className="subscription-cover-state"><StatusBadge status={sub.status} label={sub.status==='active'?'追踪中':sub.status==='paused'?'已暂停':'待核对'}/></div>{showKind&&<span className="subscription-cover-kind">{sub.media.media_type==='movie'?'电影':'剧集'}</span>}</>;
}
