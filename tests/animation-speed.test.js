import test from 'node:test'
import assert from 'node:assert/strict'
import { createAnimationReuse } from '../backend/animationReuse.js'
import { requestReviewAnimation, reviewPayload } from '../frontend/animations/reviewAnimation.js'

const sid = '11111111-1111-4111-8111-111111111111'
const otherSid = '22222222-2222-4222-8222-222222222222'
const input = { question: 'Explain slopes', conceptId: 'slopes', context: 'wrong answer A' }
test('server shares running or completed handoff only with matching session and input, with expiry', async () => {
  let now = 0, calls = 0
  const get = createAnimationReuse(async req => ({ ...req, generation: ++calls }), { now: () => now })
  const a = get(sid, input), b = get(sid, input)
  assert.equal(a, b)
  assert.deepEqual(await a, await b)
  await get(sid, input)
  assert.equal(calls, 1)
  await get(otherSid, input)
  await get(sid, { ...input, context: 'different wrong answer' })
  assert.equal(calls, 3)
  now += 180001
  await get(sid, input)
  assert.equal(calls, 4)
})
test('failed handoff can be retried; anonymous requests are not shared', async () => {
  let calls = 0
  const get = createAnimationReuse(async () => {
    if (++calls === 1) throw new Error('upstream not ready')
    return calls
  })
  await assert.rejects(get(sid, input), /upstream not ready/)
  assert.equal(await get(sid, input), 2)
  assert.equal(await get(undefined, input), 3)
  assert.equal(await get(undefined, input), 4)
})
test('review cache deduplicates requests, persists validated lessons and separates different mistakes', async t => {
  const memory = () => { const map = new Map(); return {getItem: k => map.get(k) ?? null, setItem: (k,v) => map.set(k,v)} }
  const descriptors = ['localStorage','sessionStorage'].map(k => [k,Object.getOwnPropertyDescriptor(globalThis,k)])
  for(const [k] of descriptors) Object.defineProperty(globalThis,k,{value:memory(), configurable:true})
  t.after(()=>{for(const [key, descriptor] of descriptors){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key]}})
  const concept = {id:'slopes',title:'Slopes',summary:'Rise over run',mistakes:[{prompt:'2/1?',selected:'1',expected:'2'}]}
  const expected = {engine:'direct',presentation:'generated',conceptId:'slopes',title:'Slopes',description:'Rise over run',renderer:'svg',steps:[{description:'Observe',duration:500,objects:[{id:'slope-line',type:'line',position:{x:100,y:200},dimensions:{dx:160,dy:-80,strokeWidth:2},color:'#316a4c'}]}]}
  let fetches = 0
  t.mock.method(globalThis,'fetch',async (_url, options) => {
    fetches++
    assert.equal(JSON.parse(options.body).question,reviewPayload(concept).question)
    assert.equal(JSON.parse(options.body).engine,'direct')
    assert.match(options.headers['X-Animation-Session'],/^[0-9a-f-]{36}$/)
    if(fetches===1) assert.equal(options.keepalive,true)
    return Response.json(expected)
  })
  const [a,b] = await Promise.all([requestReviewAnimation(concept,{prefetch:true}),requestReviewAnimation(concept,{prefetch:true})])
  assert.deepEqual(a,b); assert.equal(fetches,1)
  assert.deepEqual(await requestReviewAnimation(concept),expected)
  assert.equal(fetches,1)
  await requestReviewAnimation({...concept,mistakes:[{...concept.mistakes[0],selected:'3'}]})
  assert.equal(fetches,2)
})
