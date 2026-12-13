import test from "node:test";
import assert from "node:assert/strict";
import {taskGroupWitness,cleanupWitness} from "../src/daily-inventory.mjs";
const id="wa-0123456789abcdef01234567";
const label=("WA QA "+id).slice(0,27)+"\u2026\u2063";
const win=(ids=["one","two"],groups=[],selected="one",fingerprint="old")=>({windows:[{handle:1,processId:2,processStartTicks:"3",tabCount:ids.length,tabRuntimeIds:ids,selectedTabRuntimeId:selected,groups,groupFingerprint:fingerprint}]});
const base=win(),group={title:label,tabCount:1};
test("visible and collapsed one-tab owned group satisfy independent witness",()=>{
 for(const ids of [["one","two","new"],["one","two"]]){
  const r=taskGroupWitness(base,win(ids,[group]),id);
  assert(r.created&&r.background&&r.otherGroupsPreserved&&r.tabCountConsistent);
 }
});
test("wrong or multi-tab group, extra tab or changed selection refuse",()=>{
 for(const r of [taskGroupWitness(base,win(["one","two"],[{title:"other",tabCount:1}]),id),taskGroupWitness(base,win(["one","two"],[{...group,tabCount:2}]),id),taskGroupWitness(base,win(["one","two","new","other"],[group]),id)])assert(!r.created||!r.tabCountConsistent);
 assert.equal(taskGroupWitness(base,win(["one","two"],[group],"two"),id).background,false);
});
test("cleanup preserves exact original tab identity, selected tab and groups",()=>{
 assert.deepEqual(cleanupWitness(base,base),{originalTabIdsRetained:true,existingTabsPreserved:true,groupRemoved:true,baselineTabs:2,finalTabs:2});
 assert.equal(cleanupWitness(base,win(["one","replacement"])).existingTabsPreserved,false);
 assert.equal(cleanupWitness(base,win(["one","two"],[group])).groupRemoved,false);
});

test("extra tab is distinguished from an original missing tab without granting acceptance",()=>{
 const r=cleanupWitness(base,win(["one","two","extra"]));assert.equal(r.originalTabIdsRetained,true);assert.equal(r.existingTabsPreserved,false);
 assert.equal(cleanupWitness(base,win(["one","replacement"])).originalTabIdsRetained,false);
});