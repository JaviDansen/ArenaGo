import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { adminReadOwner } from './useAdminEvents';
import { getAdminBi } from '../../services/adminBiService';
import { adminReadError } from '../../services/adminEventsService';
export default function useAdminBi(navigation,eventId) {
  const auth=useAuth(),owner=adminReadOwner(auth),client=auth.httpClient;
  const scope=useMemo(()=>({}),[owner,client,eventId,navigation]);
  const live=useRef(null);live.current={scope,auth};
  const control=useRef(null),[snapshot,setSnapshot]=useState(null);
  useEffect(()=>{
    if(!owner)return undefined;
    let alive=true,generation=0,busy=false,timer=null,data=null;
    let openingAudience = false;
    let focusCycleStarted = navigation.isFocused();
    let active=AppState.currentState==='active'||AppState.currentState==null;
    const current=()=>alive&&!openingAudience&&live.current.scope===scope&&adminReadOwner(live.current.auth)===owner&&navigation.isFocused()&&active;
    async function refresh(){
      if(!current()||busy)return;
      busy=true;const ticket=generation;
      setSnapshot(previous=>({scope,data,pending:!data,refreshing:true,updatedAt:previous?.updatedAt}));
      try{
        const next=await getAdminBi(client,eventId);
        if(!current()||ticket!==generation)return;
        data=next;setSnapshot({scope,data,updatedAt:next.observedAt});
      }catch(error){
        if(!current()||ticket!==generation)return;
        if([401,403,404].includes(error?.status))data=null;
        setSnapshot(previous=>({scope,data,updatedAt:data?previous?.updatedAt:null,stale:Boolean(data),error:adminReadError(error)}));
      }finally{busy=false;if(current()&&ticket!==generation)void refresh();}
    }
    function stop(){generation++;if(timer)clearInterval(timer);timer=null;}
    function start(){stop();if(current()){void refresh();timer=setInterval(refresh,30000);}}
    const offFocus = navigation.addListener('focus', () => {
      // Navigation can report the initial focus after the effect has already started the cycle.
      if (focusCycleStarted || !navigation.isFocused()) return;
      openingAudience = false;
      focusCycleStarted = true;
      start();
    });
    const offBlur = navigation.addListener('blur', () => {
      focusCycleStarted = false;
      stop();
    });
    const subscription=AppState.addEventListener('change',state=>{active=state==='active';if(active)start();else stop();});
    function discard(expected) {
      if (!current() || data !== expected) return false;
      openingAudience = true;
      focusCycleStarted = false;
      stop();
      data = null;
      setSnapshot(null);
      return true;
    }
    control.current={scope,refresh,discard};
    start();
    return()=>{alive=false;stop();offFocus();offBlur();subscription.remove();if(control.current?.scope===scope)control.current=null;};
  },[scope,owner,client,eventId,navigation]);
  return {
    ...(owner && snapshot?.scope === scope ? snapshot : { pending: true }),
    refresh: () => control.current?.scope === scope && control.current.refresh(),
    discard: data => control.current?.scope === scope && control.current.discard(data),
  };
}
