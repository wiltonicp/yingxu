import {useEffect,useRef} from 'react';
import {Brand} from './Brand';
import {Link,useLocation} from 'react-router-dom';
import {useQuery} from '@tanstack/react-query';
import {House,Search,History,ScrollText,LibraryBig,Bookmark,ClipboardCheck,FolderArchive,ListChecks,RadioTower,Sparkles,Users,SlidersHorizontal,Plug,ArchiveRestore,type LucideIcon} from 'lucide-react';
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

export type ProfileIconTone = 'blue' | 'indigo' | 'orange' | 'green' | 'cyan' | 'rose' | 'purple' | 'teal' | 'slate';
export type ProfileNavItem = readonly [string, string, LucideIcon, ProfileIconTone];
export type ProfileNavGroup = {label: string; links: ProfileNavItem[]};

export const ME_SUBPAGE_PREFIXES = [
 '/library',
 '/requests',
 '/resources',
 '/jobs',
 '/processing-records',
 '/channels',
 '/processing',
 '/settings',
 '/users',
 '/plugins',
 '/logs',
] as const;

export function isMeSubpage(pathname:string):boolean{
 return ME_SUBPAGE_PREFIXES.some(prefix=>pathname===prefix||pathname.startsWith(prefix+'/'));
}

export function meSubpageTitle(pathname:string,admin:boolean):string{
 const seg=pathname.split('/')[1];
 switch(seg){
  case 'library':return '媒体库';
  case 'requests':return admin?'订阅审核':'我的申请';
  case 'resources':return '资源归档';
  case 'jobs':return '任务中心';
  case 'processing-records':return '整理记录';
  case 'channels':return '频道监控';
  case 'processing':return '整理设置';
  case 'settings':return pathname.startsWith('/settings/backup')?'备份与恢复':'连接设置';
  case 'users':return '用户管理';
  case 'plugins':return '插件中心';
  case 'logs':return '日志中心';
  default:return '我的';
 }
}

export function profileNavGroups(admin:boolean):ProfileNavGroup[]{
 if(!admin){
  return [
   {
    label:'常用功能',
    links:[
     ['library','媒体库',LibraryBig,'blue'],
     ['requests','我的申请',ClipboardCheck,'orange'],
    ],
   },
  ];
 }
 return [
  {
   label:'常用功能',
   links:[
    ['library','媒体库',LibraryBig,'blue'],
    ['requests','订阅审核',ClipboardCheck,'orange'],
   ],
  },
  {
   label:'媒体与运维',
   links:[
    ['resources','资源归档',FolderArchive,'indigo'],
    ['jobs','任务中心',ListChecks,'green'],
    ['processing-records','整理记录',History,'cyan'],
    ['channels','频道监控',RadioTower,'rose'],
   ],
  },
  {
   label:'系统管理',
   links:[
    ['processing','整理设置',Sparkles,'purple'],
    ['settings','连接设置',SlidersHorizontal,'blue'],
    ['settings/backup','备份与恢复',ArchiveRestore,'cyan'],
    ['users','用户管理',Users,'teal'],
    ['plugins','插件中心',Plug,'indigo'],
    ['logs','日志中心',ScrollText,'slate'],
   ],
  },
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
