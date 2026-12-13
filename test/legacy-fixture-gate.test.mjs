import test from "node:test";
import assert from "node:assert/strict";
import {parseLegacyFixtureTask} from "../src/legacy-fixture-gate.mjs";
const task={schema:1,intent:"local-form-qa",mode:"independent",effect:"local-test",provider:"playwright",existingProfile:false,descriptor:{suite:"synthetic-form"}};
test("unified explicit legacy fixture admits only the previously proven task",()=>{
 const result=parseLegacyFixtureTask(task);
 assert.deepEqual(result,task);
 assert.notEqual(result,task);
 assert(Object.isFrozen(result)&&Object.isFrozen(result.descriptor));
});
test("unified legacy fixture refuses new permissions, sites, real forms and routing overrides",()=>{
 for(const invalid of [
  null,[],{}, {...task,existingProfile:true},{...task,existingProfile:undefined},
  {...task,intent:"normal-public-content"},{...task,effect:"write"},
  {...task,provider:"native"},{...task,mode:"visible"},
  {...task,descriptor:{suite:"synthetic-form",url:"https://example.com/"}},
  {...task,descriptor:{suite:"real-form"}},{...task,authorityGranted:true},
  {...task,securityHold:true},{...task,manualStop:true},
  {...task,taskFile:"other.json"},{...task,descriptor:{suite:"synthetic-form",args:["-ScopeConfirmed"]}},
 ])assert.throws(()=>parseLegacyFixtureTask(invalid),/LEGACY_FIXED_FIXTURE_ONLY/);
});
