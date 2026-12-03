import * as Network from 'expo-network';
import {cacheRemoteSnapshot,clearPendingSnapshot,pendingSnapshots} from './localDb';
import {supabase} from './supabase';
export type SyncResult={ok:boolean;pending:number;message:string};
export async function syncSnapshots(userId:string):Promise<SyncResult>{
 if(!supabase)return{ok:false,pending:0,message:'Supabase is not configured'};
 const network=await Network.getNetworkStateAsync().catch(()=>null);
 if(!network?.isConnected||network.isInternetReachable===false)return{ok:false,pending:(await pendingSnapshots(userId)).length,message:'Offline; changes are saved on this device'};
 const{data:remote,error:readError}=await supabase.from('user_snapshots').select('snapshot').eq('user_id',userId).maybeSingle();
 if(readError)return{ok:false,pending:(await pendingSnapshots(userId)).length,message:readError.message};
 const queued=await pendingSnapshots(userId);
 if(queued.length===0&&remote?.snapshot)await cacheRemoteSnapshot(userId,remote.snapshot as Record<string,unknown>);
 for(const item of queued){const snapshot=JSON.parse(item.payload) as Record<string,unknown>;const{error}=await supabase.from('user_snapshots').upsert({user_id:userId,snapshot,updated_at:new Date().toISOString()},{onConflict:'user_id'});if(error)return{ok:false,pending:(await pendingSnapshots(userId)).length,message:error.message};await clearPendingSnapshot(userId,item.cache_key);}
 return{ok:true,pending:0,message:'All changes synced'};
}
