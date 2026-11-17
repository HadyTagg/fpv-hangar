// Dependencies are shared by the API and isolated concurrency/failure tests.
export async function commitOperation({id,digest,revision,lookup,read,execute,save}){
 const completed=async()=>{const result=await lookup(id);if(!result)return null;if(result.digest!==digest)throw Error('Operation ID was already used for different changes. Do not resubmit an altered retry.');return {...await read(),replayed:true};};
 let done=await completed();if(done)return done;
 const current=await read();if(current.revision!==revision){done=await completed();if(done)return done;throw Error('Another window changed your hangar. Refresh saved data; your original draft will still be checked.');}
 const prepared=await execute(current.data);
 try{if(await save(current.revision,prepared,{id,digest}))return {data:prepared.data,revision:current.revision+1,replayed:false};}
 catch(error){done=await completed();if(done)return done;throw error;}
 done=await completed();if(done)return done;
 throw Error('Concurrent change detected. Refresh saved data and retry.');
}
