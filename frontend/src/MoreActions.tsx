import {useId,useRef,type ReactNode} from 'react';
import {Ellipsis} from 'lucide-react';
import './simpleActions.css';

export function MoreActions({label,children}:{label:string;children:ReactNode}){
 const id=useId(),trigger=useRef<HTMLButtonElement>(null);
 return <>
  <button ref={trigger} type="button" aria-label={label+'的更多操作'} title="更多操作" popoverTarget={id} className="button-soft more-trigger"><Ellipsis size={18}/></button>
  <div id={id} popover="auto" className="simple-more" onToggle={event=>{
   const box=event.currentTarget,anchor=trigger.current;
   if(!anchor||!box.matches(':popover-open'))return;
   const rect=anchor.getBoundingClientRect();
   box.style.left=Math.max(10, Math.min(window.innerWidth-box.offsetWidth-10,rect.right-box.offsetWidth))+'px';
   box.style.top=Math.max(10,rect.bottom+box.offsetHeight+12<window.innerHeight?rect.bottom+6:rect.top-box.offsetHeight-6)+'px';
  }} onClick={event=>{if((event.target as HTMLElement).closest('button,a'))event.currentTarget.hidePopover();}}>
   {children}
  </div>
 </>;
}
