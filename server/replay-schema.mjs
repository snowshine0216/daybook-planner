// Replay envelopes contain only provider protocol fields. Content is reviewed fixture text,
// never an automatic trace export; arbitrary prose cannot be proven non-private by a regex.
const object = (v) => v && typeof v === 'object' && !Array.isArray(v);
const check = (v, schema) => {
  if (!object(v)) throw new Error('invalid replay object');
  for (const [k,x] of Object.entries(v)) {
    if (!Object.hasOwn(schema,k)) throw new Error('unknown replay body field');
    if (!schema[k](x)) throw new Error('invalid replay body field');
  }
  return true;
};
const text = (v) => typeof v === 'string' || v === null;
const number = (v) => typeof v === 'number' && Number.isFinite(v);
const tokens = (v) => check(v, {cached_tokens:number,reasoning_tokens:number,accepted_prediction_tokens:number,rejected_prediction_tokens:number,audio_tokens:number});
const usage = (v) => check(v, {prompt_tokens:number,completion_tokens:number,total_tokens:number,prompt_cache_hit_tokens:number,prompt_cache_miss_tokens:number,prompt_tokens_details:tokens,completion_tokens_details:tokens});
const message = (v) => check(v,{role:text,content:text,reasoning_content:text});
const choice = (v) => check(v,{index:number,message,finish_reason:text});
export const validateReplayBody = (v) => check(v, {id:text,object:text,created:number,model:text,system_fingerprint:text,choices:(xs)=>Array.isArray(xs)&&xs.every(choice),usage,error:(e)=>check(e,{message:text,type:text,code:text,param:text})});
