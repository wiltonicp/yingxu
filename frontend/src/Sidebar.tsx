import {useEffect,useRef} from 'react';
import {Brand} from './Brand';
import {Link,useLocation} from 'react-router-dom';
import {useQuery} from '@tanstack/react-query';
import {House,Search,History,ScrollText,LibraryBig,Bookmark,ClipboardCheck,FolderArchive,ListChecks,RadioTower,Sparkles,Users,SlidersHorizontal,Plug,type LucideIcon} from 'lucide-react';
import {api,type User,type MediaRequest} from './api';

export type NavItem=readonly [string,string,LucideIcon];
export type NavGroup={label:string;links:NavItem[]};

export function navigationGroups(admin:boolean):NavGroup[]{
 if(!admin)return [{label:'工作空间',links:[['overview','总览',House],['discover','资源发现',Search],['subscriptions','我的订阅',Bookmark],['requests','申请记录',ClipboardCheck],['library','媒体库',LibraryBig]]}];
 return [
  {label:'发现与片库',links:[['overview','总览',House],['discover','资源发现',Search],['library','媒体库',LibraryBig]]},
  {label:'订阅与处理',links:[['subscriptions','订阅管理',Bookmark],['requests','订阅审核',ClipboardCheck],['resources','资源归档',FolderArchive],['jobs','任务中心',ListChecks],['processing-records','整理记录',History]]},
  {label:'系统管理',links:[['channels','频道监控',RadioTower],['processing','整理设置',Sparkles],['settings','连接设置',SlidersHorizontal],['users','用户管理',Users],['plugins','插件',Plug],['logs','日志中心',ScrollText]]},
 ];
}

export function mobileDrawerGroups(admin:boolean):NavGroup[]{
 if(!admin){
  return [{label:'日常',links:[['requests','申请记录',ClipboardCheck],['library','媒体库',LibraryBig]]}];
 }
 return [
  {label:'日常',links:[['library','媒体库',LibraryBig],['requests','订阅审核',ClipboardCheck]]},
  {label:'运维',links:[['resources','资源归档',FolderArchive],['jobs','任务中心',ListChecks],['processing-records','整理记录',History],['channels','频道监控',RadioTower]]},
  {label:'系统',links:[['processing','整理设置',Sparkles],['settings','连接设置',SlidersHorizontal],['users','用户管理',Users],['plugins','插件',Plug],['logs','日志中心',ScrollText]]},
 ];
}

export function Sidebar({user}:{user:User}){
 const admin=user.role==='admin';
 const {pathname}=useLocation();
 const navRef=useRef<HTMLElement>(null);
 const requests=useQuery({queryKey:['requests'],queryFn:()=>api<MediaRequest[]>('/requests'),enabled:admin,refetchInterval:admin?30000:false});
 const pending=requests.isError?0:requests.data?.filter(x=>x.status==='pending').length||0;
 useEffect(()=>{
  const active=navRef.current?.querySelector('.side-nav-link.active');
  if(active&&typeof active.scrollIntoView==='function')active.scrollIntoView({block:'nearest'});
 },[pathname]);
 return <aside className="sidebar" aria-label="侧边工作空间"><Brand showVersion/>
  <nav className="side-nav" ref={navRef} aria-label="主导航">{navigationGroups(admin).map(group=><section className="side-nav-group" key={group.label} aria-label={group.label}>
   <h2 className="side-nav-label">{group.label}</h2><div className="side-nav-items">{group.links.map(([key,title,Icon])=>{
    const detailParent=(pathname.startsWith('/media/')||pathname.startsWith('/douban/'))&&key==='discover';
    const selected=pathname==='/'+key||pathname.startsWith('/'+key+'/')||detailParent;
    return <Link to={'/'+key} key={key} className={'side-nav-link'+(selected?' active':'')} aria-current={selected?'page':undefined}><Icon size={18} strokeWidth={1.7} aria-hidden="true"/><span className="side-nav-text">{title}</span>{key==='requests'&&admin&&pending>0&&<span className="side-nav-count" aria-label={pending+'条待审核'}>{pending>99?'99+':pending}</span>}</Link>;
   })}</div>
  </section>)}</nav>
 </aside>;
}
