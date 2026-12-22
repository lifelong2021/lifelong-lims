import React,{useEffect,useRef} from 'react';
export default function MasterDialog({label,small,close,children}){
 const ref=useRef(null);
 useEffect(()=>{const el=ref.current;el.showModal();return ()=>el.close()},[]);
 return <dialog ref={ref} aria-label={label} data-modal="true" data-submodal="true"
 onCancel={e=>{e.preventDefault();close()}} onKeyDown={e=>e.stopPropagation()}
 className={'master-dialog '+(small?'narrow':'')}>{children}</dialog>
}
