// Semantic interactions from the mining controls. Record IDs are discovered in the isolated browser.
export async function journeys({f,page,shot,step,locate,ensure,get,width,click:c,field:set,option:opt,press:key,has}){
  const dialog=()=>ensure(get().dialog>0,"dialog did not open");
  const closed=()=>ensure(!get().dialog,"dialog still open");
  const route=part=>ensure(get().route.startsWith("#/"+part),"expected route "+part+", got "+get().route);
  const d=":.dialog ",btn=d+".dialog-foot .primary",close=":.dialog .dialog-head .button",select=":.list-toolbar select";
  const task=":.task-code-line .text-link",record=":.record-table .mono.text-link";
  const fillDates=async()=>{await set("@开始时间 1","2026-10-04T09:30");await set("@结束时间 1","2026-10-04T10:30")};
  const snapshot=async(name)=>{if(width===1921||!["cards-my","filters","dialog-log","replay-equal"].includes(name))await shot(name)};
  const pick=async (button,kind="checkbox")=>{
    await c(button);dialog();await c(d+".tag-group input[type="+kind+"]");await c("确认选择");
  };
  const sample=async (amount="10")=>{
    await c("抽检");dialog();
    await set(":#sampling-form input","0");ensure(await locate("开始抽检").isDisabled(),"zero ratio must be rejected");
    await set(":#sampling-form input",amount);await c("开始抽检");route("quality/");
  };
  const back=":.page-title>.icon-only";
  await f("navigation","tasks",async()=>{
    await snapshot("tasks");
    if(width>=1121){await c("收起导航");await shot("collapsed");await c("展开导航")}
    await c("状态说明");dialog();await snapshot("status-task");await key(close,"Escape");closed();
    await c("挖掘任务记录");route("records");await shot("records");await c("状态说明");dialog();await shot("status-record");await c(close);
    await c("我的");route("mine");await shot("mine");await c("我的挖掘任务记录");route("mine/records");await shot("mine-records");
    await c("我的挖掘任务");await c("卡片");await snapshot("cards-my");await c("列表");
    await c("挖掘任务");await c(":.mining-config-menu summary");await shot("config");
    await key(":.mining-config-menu summary","Escape");
    for(const [text,dest] of [["数据规则","data-rules"],["场景库","definitions"],["标签规则","rules"]]){
      await c(":.mining-config-menu summary");await c(":.mining-config-links a[href='#/"+dest+"']");route(dest);ensure(get().sections.includes(text),text);
      await shot(dest);
    }
    await c(":.topbar button");route("tasks");
    if(width>800){await c("挖掘任务记录");await c(":.sidebar-nav button");route("tasks")}
  });
  await f("task-controls","tasks",async()=>{
    await step("新增挖掘任务",0,"over");await step(":.task-list .search input",0,"focus");
    await c("更多筛选");await snapshot("filters");await opt("@挖掘类型",1);await c("?^收起筛选");await c("?^更多筛选");await c("重置");if(!await has("@需求负责人"))await c("?^更多筛选");
    for(const label of ["挖掘类型","来源类型","任务状态","挖掘方式","数据用途","需求负责人","执行人"]){
      await opt("@"+label,1);await opt("@"+label,0);
    }
    await set("@提交开始日期","2026-10-04");await set("@提交结束日期","2026-11-30");
    await set("@提交开始日期","");await set("@提交结束日期","");await c("收起筛选");
    await set(":.task-list .search input","_EMPTY_CASE_");ensure(!await has(task),"query");await shot("empty-search");
    await c("清空搜索");await set(":.task-list .search input","_EMPTY_CASE_");await c("清空筛选");await c("列设置");dialog();await shot("columns");
    const boxes=d+'input[type="checkbox"]';
    for(let i=0;i<await page.locator(boxes.slice(1)).count();i++){await c(boxes,i);await c(boxes,i)}
    await c(boxes);await c("完成");closed();await c("列设置");await c(boxes);await c("完成");
    await c("下一页");await shot("tasks-page2");await c("上一页");await c(":.page-number",1);await opt("@每页条数",1);await c("卡片");await shot("task-cards");
    await c(":.record-card .task-copy");await c("列表");await c(":.task-copy");await shot("copy");
  });
  await f("all-tasks","tasks",async()=>{
    await opt("@每页条数",2);
    const codes=await page.locator(".task-code-line .text-link:visible").allTextContents();
    ensure(codes.length,"task data missing");
    for(const [i,code] of codes.entries()){
      await c(task,i);route("task/");ensure(await locate(":.task-page-identity h1").innerText()===code,"task mismatch");
      await shot("detail-"+(i+1));
      for(let j=0;j<await page.locator(".result-dataset:visible").count();j++){await c(":.result-dataset",j);await c("关闭数据集提示")}
      await c("数据规则");await c("场景编排");await c("概览");await c("?^挖掘记录");
      await c("数据规则");await c("场景编排");await c("概览");await c("挖掘结果");await c(back);
      route("tasks");
    }
  });
  await f("detail-empty","tasks",async()=>{
    await c(task);await shot("detail-empty");await c("卡片");await c("列表");await c("刷新");
    await c("?^挖掘记录");await shot("imports-empty");await c("数据规则");await shot("imports-rules");await c("场景编排");await shot("imports-scene");await c("概览");
    await c(":.task-related summary");await shot("related");
    if(!await has(":.task-related button"))await c(":.task-related summary");
    if(await has(":.task-related button")){await c(":.task-related button");route("task/")}
    await c(back);
  });
  await f("detail-results","tasks",async()=>{
    await c(task,1);await shot("detail-data");await c("导出");await c("下载");await c("刷新");
    await c(":.result-dataset");await shot("dataset-hint");await c("关闭数据集提示");
    await c("卡片");await shot("result-cards");await c("列表");await opt("@每页条数",1);await c("数据规则");await shot("detail-rules");
    if(await has(":.task-workspace-info details summary"))await c(":.task-workspace-info details summary");
    await c("查看 JSON");await shot("data-json");await c("复制 JSON");await c("收起 JSON");
    await c("场景编排");await shot("detail-scene");await c("概览");await c("?^挖掘记录");await shot("import-records");
    const toggles=await page.locator(".import-row-toggle:visible").count();
    for(let i=0;i<toggles;i++)await c(":.import-row-toggle",i);
    await shot("import-expanded");
    for(let i=0;i<3;i++)await opt(":.mining-record-filters select",1,i);
    await set("@开始时间","2026-10-04");await set("@结束时间","2026-11-30");await c("筛选");await shot("imports-filter");await c("重置");await c("刷新");await c("挖掘结果");
    await c("删除");dialog();await shot("delete-task");await c("取消");await c(back);route("tasks");
  });
  await f("my-navigation","mine",async()=>{
    await c(task);route("task/");ensure(get().route.includes("from=mine"));await c(back);route("mine");
    await c("我的挖掘任务记录");await c(record);dialog();await c(close);
    await c(":.record-table .text-link.secondary");route("task/");await c(back);route("mine/records");
    await c("切片回放");route("replay/");await c(":.replay-page-head button");route("mine/records");
    await c("快捷挖掘");route("quick");await c("取消");route("mine/records");
  });
  await f("claim-release","tasks",async()=>{
    const row=page.locator(".task-table tbody tr:visible").filter({hasText:"分配给我"}).first();
    const code=await row.locator(".task-code-line .text-link").innerText();
    await c("分配给我");await c(code);await shot("claimed");await c("丢弃任务");dialog();await shot("release");await c("取消");
    await c("丢弃任务");await c("确认丢弃任务");closed();ensure(!await has("丢弃任务"));
  });
  for(const flow of ["file","url"]){
    await f("import-"+flow,"tasks",async()=>{
      await c("分配给我");await c("导入结果");dialog();await shot("import-"+flow+"-open");
      await c("保存");dialog();
      if(flow==="url"){await c("文件地址导入");await set(":#import-form input","offline/fixture.csv")}
      else{await c("文件地址导入");await c("文件流导入");await step(":#import-form input",0,"file")}
      await opt(":#import-form select",1);await pick("选择标签");await shot("import-"+flow);await c("保存");closed();await shot("imported-"+flow);if(await has(":.import-row-toggle"))await c(":.import-row-toggle");
    });
  }
  await f("task-delete","tasks",async()=>{
    const code=await locate(task).innerText();await c("删除");await c("确认删除");closed();ensure(!await has(code),"not deleted");
  });
  await f("task-finish","tasks",async()=>{
    await opt("@每页条数",2);
    if(!(await has("结束任务"))){
      // Use a real, editable record with progress. Change the target only in the isolated browser.
      const row=page.locator(".task-table tbody tr:visible").filter({hasText:"执行中"}).filter({has:page.locator(".progress span:not([style*='width: 0%'])")});
      const user=await page.locator(".profile b").textContent();
      const mine=row.filter({hasText:user}).first();
      if(await mine.count()){
        await c(mine.getByRole("button",{name:"编辑",exact:true}));await set(':input[placeholder="请输入需求量"]',"1");
        await c("下一步");if(await has("下一步"))await c("下一步");await c("保存修改");
      }
    }
    ensure(await has("结束任务"),"no eligible task in prototype");await c("结束任务");dialog();await shot("finish-task");await c("确认结束任务");closed()
  });
  await f("record-controls","records",async()=>{
    for(const label of ["场景模板","执行状态","抽检状态","发起人"]){await opt("@"+label,1);await opt("@"+label,0)}
    await set(":.search input","_EMPTY_CASE_");await shot("record-none");await set(":.search input","");
    await opt("@每页条数",2);const count=await page.locator(".record-table .mono.text-link:visible").count();
    ensure(count,"no records");
    for(let i=0;i<count;i++){
      await c(record,i);dialog();await shot("run-"+(i+1));await c(":.run-detail-header .tabs button",1);await shot("batches-"+(i+1));
      if(await has(":.generation-batch-summary")){
        if(await has("复制地址"))await c("复制地址");
        await c(":summary.generation-batch-summary");await c(":summary.generation-batch-summary");
        await opt("@生成批次",1);await opt("@生成批次",0);
        if(await has(d+".generation-batch .view-switch")){await c("卡片");await shot("batch-cards");await c("列表")}
        await opt("@生成批次",0);
      }
      await c(close);
    }
    await c(":.record-table .text-link.secondary");route("task/");await c(back);
  });
  await f("record-detail","records",async()=>{
    await c(record);dialog();await shot("record-drawer");await c("查看数据源 JSON");await shot("run-json");
    if(await has("复制 JSON"))await c("复制 JSON");
    if(get().dialog>1)await c(close,-1);else if(await has("?^收起数据源"))await c("?^收起数据源");
    if(await has(":.run-scene-details summary"))await c(":.run-scene-details summary");
    await c("查看数据规则 JSON");await shot("record-rule-json");if(get().dialog>1)await c(close,-1);
    await c("查看结果");await shot("run-result");if(await has("复制地址"))await c("复制地址");await c(close,-1);
    if(get().dialog)await c(close);await c("操作记录");dialog();await snapshot("dialog-log");await c("概览");await c(close);
  });
  await f("rerun","records",async()=>{
    await c("重跑");dialog();await shot("rerun");await c("取消");await c("重跑");await c("确认重跑");closed();await shot("rerun-active");
  });
  await f("dataset","records",async()=>{
    await c("生成数据集");dialog();await shot("dataset");await c(btn);dialog();
    await opt(d+"select",1,0);await opt(d+"select",1,1);
    if(await has(":.generation-rule-summary summary")){await c(":.generation-rule-summary summary");await shot("dataset-rules")}
    await set(d+"input","QA_Mining");await c(btn);dialog();ensure(get().toasts.includes("生成"));await shot("dataset-created");
  });
  await f("replay","records",async()=>{
    await c("切片回放");route("replay/");await shot("replay");
    await c("下一帧");await c("上一帧");await c("播放");await page.waitForTimeout(160);await c("暂停");
    await key("@播放进度","ArrowRight");await c(":.replay-view-options input[value=equal]");await snapshot("replay-equal");
    await c(":.replay-view-options input[value=main]");await opt("@主视图摄像头",1);await c(":.camera-picker summary");
    for(const box of await page.locator(".camera-options input:visible").all()){await c(box);await c(box)}
    await c(":.camera-options input");await shot("cameras");await c(":.camera-options input");await c(":.camera-picker summary");
    await c(":.replay-clip-item",1);await c("下一页切片");await c("上一页切片");
    for(let i=1;i<await locate("@抽检结果筛选").locator("option").count();i++){await opt("@抽检结果筛选",i);if(await has(":.replay-clip-item"))await c(":.replay-clip-item")}
    await opt("@抽检结果筛选",0);await c("放大轨迹展示");dialog();await shot("track");await c(close);await c(":.replay-page-head button");route("records");
  });
  await f("sampling","records",async()=>{
    await c("抽检");await shot("sample-ratio");await c("取消");await sample();await shot("quality");
    await c(":.replay-clip-row input");await c(":.replay-clip-row input",1);await c("标为合格");await c(":.replay-clip-item");
    await c(":.replay-clip-item",2);await key(":.replay-clip-item","2",2);await shot("quality-bulk");await key(":.replay-clip-item","1",2);
    await c("保存进度");await c("标为不合格");await c(":.replay-page-head button");dialog();await shot("quality-exit");await c("继续抽检");
    await c(":.replay-page-head button");await c("保存进度并退出");route("records");await c("抽检");route("quality/");
    await c(":.replay-select-all input");await c("标为合格");await c("完成抽检");route("replay/");await shot("quality-done");await c("生成数据集");dialog();await c("取消");
  });
  await f("quality-drop","records",async()=>{
    await sample("0.01");await c("标为不合格");await c(":.replay-page-head button");await c("放弃未保存修改");route("records");
    await c("抽检");route("quality/");await c(":.replay-select-all input");await c("标为不合格");await c("完成抽检");route("replay/");await shot("quality-rejected");
  });
  await f("all-tags","new",async()=>{
    await c("选择标签");
    for(let lib=0;lib<await locate("@标签库").locator("option").count();lib++){
      await opt("@标签库",lib);
      const groups=page.locator(".dialog .tag-group");
      for(let i=0;i<await groups.count();i++){
        const group=groups.nth(i);
        if(await group.getAttribute("open")!==null)await c(group.locator("summary"));
        await c(group.locator("summary"));
        for(const x of await group.locator("input:visible:enabled").all())await c(x);
      }
      await shot("tag-library-"+lib);
    }
    await c("确认选择");closed();
  });
  await f("ego-groups","definitions",async()=>{
    await c("新增场景模板");await c("选择自车标签");
    const branches=page.locator(".ego-tree details");
    for(let i=0;i<await branches.count();i++){
      const b=branches.nth(i);
      if(await b.getAttribute("open")!==null)await c(b.locator("summary").first());
      await c(b.locator("summary").first());
      for(const el of await b.locator("input:visible:enabled").all())await c(el);
    }
    await shot("ego-selected");await c("确认选择");await c("取消");closed();
  });
  await f("rule-options","rules",async()=>{
    await c("新增标签规则");await c("选择标签");
    for(const input of await page.locator(".picker-controls ~ .tag-group input:visible:enabled").all())await c(input);
    if(!await locate("确认选择").isEnabled())for(const input of await page.locator(".tag-group input:visible:enabled").all())await c(input);
    await c("确认选择");await c(":.rule-form .picked .button");await c("确认选择");await c("取消");closed();
  });
  await f("collection-options","quick",async()=>{
    for(let i=0;i<3;i++)await c(":.collection-segments label",i);
    await c(":.vehicle-dropdown summary");
    for(const x of await page.locator(".vehicle-options input:visible:enabled").all())await c(x);
    await c(":.vehicle-dropdown summary");
    for(const x of await page.locator('[aria-label="行政区"] input:visible:enabled').all())await c(x);
    await shot("collection-options");await c(back);route("records");
  });
  await f("cascade","rules",async()=>{
    await c("编辑");await c(":.rule-type-trigger");await key(":.rule-type-trigger","Escape");
    const queue=[[]],done=new Set();
    const open=async path=>{
      if(!await has(":.rule-cascade"))await c(":.rule-type-trigger");
      for(let d=0;d<path.length;d++)await c(":.cascade-column:nth-child("+(d+1)+") .cascade-option",path[d]);
    };
    while(queue.length){
      const path=queue.shift();await open(path);
      const level=path.length+1;
      ensure(level<=8,"unexpected cascade depth");
      const column=":.cascade-column:nth-child("+level+") .cascade-option";
      const options=await page.locator(column.slice(1)).evaluateAll(xs=>xs.map(x=>({nested:x.hasAttribute("aria-expanded"),name:x.dataset.path||x.textContent})));
      ensure(options.length>0,"no cascade options");
      for(const [idx,item] of options.entries()){
        const k=path.join("-")+"-"+idx;
        ensure(!done.has(k),"duplicate cascade visit");done.add(k);
        if(item.nested){queue.push([...path,idx]);continue}
        await open(path);await c(column,idx);
        if(await has(":.rule-attributes select")){
          for(const selectEl of await page.locator(".rule-attributes select:visible:enabled").all()){
            if(await selectEl.locator("option").count()>1)await opt(selectEl,1);
          }
        }
        for(const box of await page.locator(".rule-attributes input:visible:enabled").all()){
          if((await box.getAttribute("type"))==="number")await key(box,"ArrowUp");else await set(box,"QA");
        }
      }
    }
    await c("取消");closed();
  });
  await configurationJourneys();
  await formJourneys();
  async function configurationJourneys(){
    for(const [r,labels] of [["data-rules",["项目","数据集类型"]],["definitions",["是否自动化"]],["rules",["规则类型","启用状态","维护人"]]]){
      await f("library-"+r,r,async()=>{
        const search=":.search input";
        await set(search,"_EMPTY_CASE_");await shot(r+"-empty");await set(search,"");
        for(const label of labels){await opt("@"+label,1);await opt("@"+label,0)}
        await opt("@每页条数",1);await c("卡片");await shot(r+"-cards");
        await c("查看");dialog();await shot(r+"-view");await c(close);
        await c("列表");const names=".list-surface tbody .text-link";
        for(let i=0;i<await page.locator(names+":visible").count();i++){
          await c(":"+names,i);dialog();await shot(r+"-row-"+(i+1));await c(close);
        }
        await c("编辑");await shot(r+"-edit");await c("取消");closed();
      });
    }
    await f("data-template","data-rules",async()=>{
      await c("新增数据规则模板");dialog();await c("保存模板");dialog();await shot("rule-template");
      await set(d+'input[placeholder="请输入模板名称"]',"QA template");
      await opt(d+"select",1);await opt(d+"select",0,2);await opt(d+"select",1,1);for(const item of await page.locator(".dialog input[type=number]:visible").all())await key(item,"ArrowUp");await opt(d+"select",2,1);
      for(let i=0;i<await page.locator(".dialog input[type=number]:visible").count();i++)await key(d+"input[type=number]","ArrowUp",i);
      await opt(d+"select",1,-1);
      const numbers=".dialog input[type=number]";
      for(let i=0;i<await page.locator(numbers+":visible").count();i++)await key(":"+numbers,"ArrowUp",i);
      await shot("rule-template-filled");await c("保存模板");closed();await set(":.search input","QA template");await c("QA template");await c(close);
      await c("编辑");await opt(d+"select",0,1);await c("保存模板");closed();
    });
    await f("scene-template","definitions",async()=>{
      await c("新增场景模板");dialog();await c("保存模板");dialog();await shot("scene-editor");
      await set(d+'input[placeholder="请输入场景名称"]',"QA scene");ensure(await locate(d+"input",1).evaluate(e=>e.readOnly),"type is read only in this editor");await key(d+"input[type=number]","ArrowUp");await key(d+"input[type=number]","ArrowUp",1);await set(d+"textarea","QA");
      await c(d+"input[type=radio]",1);await c(d+"input[type=radio]",0);
      await c("选择静态标签");await shot("static-tags");
      await opt("@标签库",1);await opt("@标签库",0);await set(d+".search input","道路");await set(d+".search input","");
      await c(d+".tag-group input");await c(d+".tag-group input",1);await c("确认选择");
      if(await has(d+".static-rule-fields select"))await opt(d+".static-rule-fields select",1);
      for(const x of ["高度过滤","方向过滤","匹配缓冲区"])if(await has("@"+x))await c("@"+x);
      if(await has(':input[placeholder="输入米数"]'))await set(':input[placeholder="输入米数"]',"10");
      await shot("static-conditions");if(await has(d+".static-rule-fields select"))await opt(d+".static-rule-fields select",0,-1);
      await c("选择自车标签");await shot("ego-tags");await c(d+".ego-leaves input");await c("确认选择");
      await shot("scene-complete");await c("保存模板");closed();
      await set(":.search input","QA scene");await c("QA scene");await c(close);await c("编辑");await c("编辑静态标签");await c(":.dialog:has(.picker-controls) .dialog-foot .button",0);
      await c("编辑自车标签");await c("确认选择");await c("保存模板");closed();
      await c("删除");dialog();await shot("scene-delete");await c("取消");await c("删除");await c("确认删除");closed();
    });
    await f("rule-bulk","rules",async()=>{
      await c("@选择本页规则");await shot("rules-bulk");await opt("@批量操作",2);
      if(!(await has("@批量操作")))await c("@选择本页规则");await opt("@批量操作",1);
      for(let i=0;i<await page.locator("tbody .switch:visible").count();i++){
        await c(":tbody .switch",i);await c(":tbody input[type=checkbox]",i);
      }
      await shot("rules-selected");await c("@选择本页规则");
      await c("卡片");if(await has(":.record-card .switch"))await c(":.record-card .switch");
    });
    await f("rule-new","rules",async()=>{
      await c("新增标签规则");await shot("rule-add");await c("保存规则");dialog();
      await pick("选择标签","radio");await shot("rule-picked");await c(":.rule-type-trigger");await shot("rule-cascade");
      await c(":.cascade-column:last-child .cascade-option",1);
      if(await has(":.rule-attributes select"))await opt(":.rule-attributes select",1);
      await opt(d+"select",1,-1);await set(d+"textarea","QA rule");await c("规则代码");await shot("rule-code");
      await c("编辑代码");await shot("rule-code-editor");const code=d+"textarea";
      const raw=await locate(code,-1).inputValue();await set(code,raw+"\n ",-1);
      if(await locate("应用代码").isDisabled())await set(code,JSON.stringify({...JSON.parse(raw),note:"QA"},null,2),-1);
      await c("应用代码");await shot("rule-applied");await c("按配置生成");
      if(await has("返回"))await c("返回");
      await c("保存规则");closed();
    });
    await f("rule-history","rules",async()=>{
      await c("查看");await c("规则代码");await shot("rule-code-view");await c("返回");await c(close);
      await c("编辑");await c(":.rule-form .picked .button");await c(":.dialog:has(.picker-controls) .dialog-foot .button");await c("规则代码");await c("编辑代码");await c("取消编辑");await c("返回");
      await set(d+"textarea","QA edit");await c("保存规则");closed();
      await c("版本");dialog();await shot("rule-history");
      if(await locate(':select[aria-label="规则版本"]').locator("option").count()>1)await opt(':select[aria-label="规则版本"]',1);
      await c("规则代码");await shot("history-code");await c("返回");await c(close);closed();
    });
  }
  async function formJourneys(){
    const code=':input[placeholder="请输入任务编码"]',prefix=':input[placeholder="请输入前缀"]';
    const formSelect=":.wizard select", first=async()=>{
      await set(code,"QA-MIN-100");await c(":.collection-segments label",1);
      await set(prefix,"sample");await set(':input[placeholder="请输入需求量"]',"2");await set(':.wizard input[type=date]',"2027-03-05");
      await opt(formSelect,1,2);await set(":.wizard textarea","QA description");await opt(":.wizard-rule-control select",1);
    };
    await f("task-draft","tasks",async()=>{
      await c("新增挖掘任务");await shot("new-task");await c("保存草稿");await shot("draft-invalid");route("new");
      await set(code,"QA-DRAFT-1");await c("保存草稿");route("task/");await shot("draft-saved");
      await c("编辑");await first();await c("下一步");await shot("draft-scene");await c("上一步");await c("取消");route("task/");
    });
    await f("task-new","tasks",async()=>{
      await c("新增挖掘任务");route("new");await c("下一步");await shot("new-invalid");
      await first();await opt(formSelect,1);await opt(formSelect,0);await c("选择标签");await shot("tags-select");
      await c(d+".tag-group summary");await c(d+".tag-group summary");await c(d+".tag-group input");await c("确认选择");
      await c("编辑标签");await c("取消",-1);
      await c("调整规则");await shot("adjust-rules");await c("收起调整");await shot("new-filled");await c("下一步");
      await shot("new-scene");
      if(await has(":.scene-toggle input"))await c(":.scene-toggle input",0);
      if(await has(":.scene-config-nav"))await opt(":.wizard select",1);
      await c("下一步");await shot("new-confirm");await c("提交任务");route("task/");await shot("new-saved");
    });
    await f("task-edit","tasks",async()=>{
      await c("编辑",1);route("new/");await shot("edit-task");await opt(":.wizard-rule-control select",0);await c("下一步");await shot("edit-scene");
      await c("添加配置");await shot("edit-added");await c(":.scene-config-nav .tabs button");await c(":.scene-config-nav .tabs button",1);await c("移除当前配置");
      await c("下一步");await shot("edit-confirm");await c(":.steps button",1);await c(":.steps button");await c("下一步");await c("下一步");await c("修改",0);await c("下一步");await c("下一步");await c("上一步");
      await c("下一步");await c("保存修改");route("task/");
    });
    await f("task-link","new",async()=>{
      await opt(formSelect,0,1);await opt(formSelect,1,2);await shot("task-linked");await c(back);route("tasks");
    });
    await f("task-manual","tasks",async()=>{
      await c("编辑",1);await c("下一步");await opt(formSelect,0);await shot("scene-manual");await c("下一步");await shot("scene-validation");
      await c(":.scene-toggle input",1);await shot("scene-none");if(await has("下一步"))await c("下一步");
      await c("取消");route("task/");
    });
    await f("task-quick","tasks",async()=>{
      await c("快捷挖掘",1);route("quick/");await shot("quick-task");await c("添加时间段");await c("移除时间段 2");
      await c("发起挖掘");dialog();await shot("quick-created");await c(close);route("records");await c(record);dialog();await c(close);
    });
    await f("quick-new","records",async()=>{
      await c("快捷挖掘");route("quick");await shot("quick");await c("下一步");await shot("quick-invalid");
      await opt(formSelect,1);await opt(formSelect,0);await c(":.collection-segments label");await c(":.vehicle-dropdown summary");await shot("vehicles");
      await c(":.vehicle-options input");await c(":.vehicle-dropdown summary");await c(':[aria-label="行政区"] .check-group input');
      await c("添加时间段");await set("@开始时间 2","2026-10-05T11:30");await set("@结束时间 2","2026-10-05T10:00");await fillDates();
      await c("下一步");await shot("quick-date-error");await c("移除时间段 2");await c("下一步");await shot("quick-scene");
      await opt(formSelect,1);await c("下一步");await shot("quick-confirm");await c(":.steps button");await c("下一步");await c("下一步");await c("发起挖掘");dialog();await c(close);route("records");
    });
    await f("missing","task/__offline_unknown__",async()=>{await shot("missing");await c("返回挖掘任务");route("tasks")});
  }


}


