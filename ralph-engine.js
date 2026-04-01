/**
 * Ralph 模式迭代引擎 v1.1 - 集成验证器
 * 拉尔夫循环实现 - 自主迭代修复直到成功
 * 
 * 用法:
 * const ralph = require('./ralph-engine.js');
 * const result = await ralph.executeWithIterations(task, options);
 */

const { RalphValidator, extractError, manageRalphContext } = require('./ralph-validator.js');

// ───────────────────────────────────────────────────────────
// 1. Ralph 模式配置
// ───────────────────────────────────────────────────────────

const RalphConfig = {
  // 默认最大迭代次数
  DEFAULT_MAX_ITERATIONS: 5,
  
  // 聪明区间：上下文窗口使用率 30-60%
  CONTEXT_WINDOW_TARGET: { min: 0.3, max: 0.6 },
  
  // 迭代模式
  MODES: {
    // 激进模式：快速迭代，适合简单任务
    AGGRESSIVE: { maxIterations: 3, timeout: 10000 },
    // 标准模式：平衡迭代，适合大多数任务
    STANDARD: { maxIterations: 5, timeout: 20000 },
    // 保守模式：深度迭代，适合复杂任务
    CONSERVATIVE: { maxIterations: 7, timeout: 30000 }
  },
  
  // 任务类型到迭代模式的映射
  TASK_TYPE_MAPPING: {
    'code-fix': 'AGGRESSIVE',      // 代码修复
    'code-generate': 'STANDARD',   // 代码生成
    'refactor': 'STANDARD',        // 重构
    'optimization': 'CONSERVATIVE', // 优化
    'debug': 'AGGRESSIVE',         // 调试
    'default': 'STANDARD'
  }
};

// ───────────────────────────────────────────────────────────
// 2. 任务类型评估
// ───────────────────────────────────────────────────────────

/**
 * 评估任务类型，判断是否适合 Ralph 模式
 * @param {string} task - 任务描述
 * @returns {Object} 任务类型评估结果
 */
function evaluateTaskType(task) {
  const normalizedTask = task.toLowerCase();
  
  // 适合 Ralph 模式的关键词
  const ralphKeywords = {
    'code-fix': ['修复', 'bug', '错误', '失败', '不工作', '报错', '异常'],
    'code-generate': ['生成', '创建', '实现', '编写', '开发'],
    'refactor': ['重构', '优化结构', '改进', '整理'],
    'optimization': ['优化', '性能', '加速', '提升'],
    'debug': ['调试', '排查', '定位问题', '为什么']
  };
  
  // 不适合 Ralph 模式的关键词
  const notRalphKeywords = [
    '审美', '设计', '好看', '美观', 'UI', 'UX',
    '架构', '决策', '选择', '安全', '加密', '认证',
    '模糊', '大概', '可能', '随便', '看着办'
  ];
  
  // 检查是否不适合 Ralph 模式
  for (const kw of notRalphKeywords) {
    if (normalizedTask.includes(kw.toLowerCase())) {
      return {
        suitable: false,
        reason: '包含不适合 Ralph 模式的关键词：' + kw,
        taskType: 'manual-review',
        mode: 'manual'
      };
    }
  }
  
  // 检查适合的类型
  for (const [type, keywords] of Object.entries(ralphKeywords)) {
    for (const kw of keywords) {
      if (normalizedTask.includes(kw)) {
        return {
          suitable: true,
          taskType: type,
          mode: 'ralph',
          recommendedConfig: RalphConfig.TASK_TYPE_MAPPING[type]
        };
      }
    }
  }
  
  // 默认：中等适合度，需要进一步评估
  return {
    suitable: 'conditional',
    taskType: 'general',
    mode: 'hybrid',
    reason: '无明确 Ralph 模式特征，建议混合模式'
  };
}

// ───────────────────────────────────────────────────────────
// 3. 验证函数（集成 RalphValidator）
// ───────────────────────────────────────────────────────────

/**
 * 验证输出是否满足要求（使用 RalphValidator）
 */
async function validateOutput(output, task, language = 'javascript') {
  try {
    const validator = new RalphValidator({ language });
    const result = await validator.validate(output, task);
    return result.pass;
  } catch (error) {
    console.error('验证异常:', error.message);
    return false;
  }
}

/**
 * 提取错误信息（使用导出的 extractError）
 */
function extractErrorWrapper(output) {
  return extractError(output);
}

// ───────────────────────────────────────────────────────────
// 4. 上下文管理
// ───────────────────────────────────────────────────────────

/**
 * 管理上下文，保持在"聪明区间"
 * @param {Array} history - 历史记录
 * @param {Object} current - 当前状态
 * @returns {Object} 优化后的上下文
 */
function manageContext(history, current) {
  // Ralph 循环的核心：清空历史，保留当前代码和错误信息
  return {
    currentCode: current.code,
    currentError: current.error,
    iterationCount: current.iteration,
    // 只保留关键元数据，不保留完整历史
    metadata: {
      task: current.task,
      startTime: current.startTime,
      attempts: current.iteration
    }
  };
}

// ───────────────────────────────────────────────────────────
// 5. Ralph 模式执行引擎
// ───────────────────────────────────────────────────────────

/**
 * Ralph 模式主执行函数
 * @param {string} task - 任务描述
 * @param {Object} options - 配置选项
 * @returns {Promise<Object>} 执行结果
 */
async function executeWithIterations(task, options = {}) {
  const config = {
    maxIterations: options.maxIterations || RalphConfig.DEFAULT_MAX_ITERATIONS,
    timeout: options.timeout || 20000,
    mode: options.mode || 'STANDARD',
    ...options
  };
  
  console.log(`【Ralph 模式启动】任务：${task.substring(0, 50)}...`);
  console.log(`配置：最大迭代 ${config.maxIterations} 次，超时 ${config.timeout}ms`);
  
  const startTime = Date.now();
  let iteration = 0;
  let lastError = null;
  let context = {
    task,
    startTime,
    iteration: 0,
    code: null,
    error: null
  };
  
  const iterationHistory = [];
  
  while (iteration < config.maxIterations) {
    iteration++;
    context.iteration = iteration;
    
    console.log(`\n━━━【迭代 ${iteration}/${config.maxIterations}】━━━`);
    
    try {
      // Step 1: 生成/修复代码
      const output = await generateOrFix(task, context);
      
      // Step 2: 验证输出
      const isValid = await validateOutput(output);
      
      if (isValid) {
        console.log(`✓ 迭代 ${iteration} 成功，通过验证`);
        return {
          success: true,
          iterations: iteration,
          duration: Date.now() - startTime,
          output: output.content,
          mode: 'ralph',
          history: iterationHistory
        };
      }
      
      // Step 3: 提取错误信息
      lastError = extractError(output);
      console.log(`✗ 迭代 ${iteration} 失败：${lastError || '验证未通过'}`);
      
      // Step 4: 记录迭代历史
      iterationHistory.push({
        iteration,
        success: false,
        error: lastError,
        timestamp: Date.now()
      });
      
      // Step 5: 管理上下文（清空历史，保留关键信息）
      context = manageContext(iterationHistory, {
        ...context,
        code: output.code,
        error: lastError
      });
      
    } catch (error) {
      console.error(`迭代 ${iteration} 异常：`, error.message);
      
      iterationHistory.push({
        iteration,
        success: false,
        error: error.message,
        timestamp: Date.now()
      });
      
      context.error = error.message;
    }
    
    // 检查超时
    if (Date.now() - startTime > config.timeout) {
      console.log('⚠ 超时，终止迭代');
      break;
    }
  }
  
  // 达到最大迭代次数或超时，返回最佳结果
  console.log(`\n【Ralph 模式完成】共 ${iteration} 次迭代，耗时 ${Date.now() - startTime}ms`);
  
  return {
    success: false,
    iterations: iteration,
    duration: Date.now() - startTime,
    output: context.code || '未能生成有效输出',
    lastError: lastError,
    mode: 'ralph',
    history: iterationHistory,
    reason: iteration >= config.maxIterations ? '达到最大迭代次数' : '超时'
  };
}

/**
 * 生成或修复代码（需要根据实际环境实现）
 * @param {string} task - 任务描述
 * @param {Object} context - 上下文
 * @returns {Promise<Object>} 生成结果
 */
async function generateOrFix(task, context) {
  // TODO: 根据实际环境实现
  
  // 第一次迭代：生成代码
  if (!context.code) {
    return {
      code: `// TODO: 实现 ${task}`,
      content: `初次生成：${task}`,
      error: null
    };
  }
  
  // 后续迭代：根据错误修复代码
  return {
    code: `// 修复版本：${context.error}`,
    content: `修复版本：${context.error}`,
    error: null
  };
}

// ───────────────────────────────────────────────────────────
// 6. 混合模式（Ralph + 九子）
// ───────────────────────────────────────────────────────────

/**
 * 混合模式：Ralph 迭代 + 九子角色协作
 * @param {string} task - 任务描述
 * @param {Array} roles - 激活的角色列表
 * @param {Object} options - 配置选项
 * @returns {Promise<Object>} 执行结果
 */
async function executeHybrid(task, roles, options = {}) {
  console.log(`【混合模式启动】任务：${task.substring(0, 50)}...`);
  console.log(`激活角色：${roles.join(' + ')}`);
  console.log(`Ralph 迭代：${options.maxIterations || 3} 次`);
  
  const startTime = Date.now();
  let bestResult = null;
  
  for (let iteration = 1; iteration <= (options.maxIterations || 3); iteration++) {
    console.log(`\n━━━【混合迭代 ${iteration}】━━━`);
    
    // 调用九子角色协作
    const collaborationResult = await executeNineWisdomCollaboration(task, roles);
    
    // 验证结果
    const isValid = await validateOutput(collaborationResult);
    
    if (isValid) {
      console.log(`✓ 迭代 ${iteration} 成功`);
      return {
        success: true,
        iterations: iteration,
        duration: Date.now() - startTime,
        output: collaborationResult,
        mode: 'hybrid'
      };
    }
    
    console.log(`✗ 迭代 ${iteration} 需要改进`);
    bestResult = collaborationResult;
    
    // 根据反馈调整
    if (options.adjustOnFailure) {
      task = adjustTaskBasedOnFeedback(task, collaborationResult);
    }
  }
  
  return {
    success: false,
    iterations: options.maxIterations || 3,
    duration: Date.now() - startTime,
    output: bestResult,
    mode: 'hybrid'
  };
}

/**
 * 执行九子角色协作（需要集成到九子智囊）
 */
async function executeNineWisdomCollaboration(task, roles) {
  // TODO: 调用九子智囊的协作逻辑
  return { content: `九子协作结果：${roles.length} 个角色处理 ${task}` };
}

/**
 * 根据反馈调整任务
 */
function adjustTaskBasedOnFeedback(task, result) {
  // TODO: 实现反馈调整逻辑
  return task;
}

// ───────────────────────────────────────────────────────────
// 7. 导出
// ───────────────────────────────────────────────────────────

module.exports = {
  // 核心函数
  executeWithIterations,
  executeHybrid,
  evaluateTaskType,
  
  // 配置
  RalphConfig,
  
  // 工具函数
  validateOutput,
  extractError,
  manageContext,
  generateOrFix
};

// ───────────────────────────────────────────────────────────
// 8. 测试用例
// ───────────────────────────────────────────────────────────

if (require.main === module) {
  console.log('=== Ralph 模式测试 ===\n');
  
  (async () => {
    // 测试 1: 任务类型评估
    console.log('【测试 1】任务类型评估');
    const testTasks = [
      '修复这个 bug，代码报错了',
      '帮我设计一个好看的 UI',
      '生成一个用户登录功能',
      '优化这段代码的性能',
      '帮我决定用什么架构'
    ];
    
    for (const task of testTasks) {
      const eval = evaluateTaskType(task);
      console.log(`任务：${task.substring(0, 20)}...`);
      console.log(`  适合 Ralph: ${eval.suitable}, 类型：${eval.taskType}, 模式：${eval.mode}\n`);
    }
    
    // 测试 2: Ralph 模式执行（模拟）
    console.log('\n【测试 2】Ralph 模式执行（模拟）');
    const result = await executeWithIterations('修复代码错误', { maxIterations: 3 });
    console.log('结果:', JSON.stringify(result, null, 2));
    
    // 测试 3: 混合模式（模拟）
    console.log('\n【测试 3】混合模式（模拟）');
    const hybridResult = await executeHybrid('复杂任务', ['囚牛', '睚眦', '负屃'], { maxIterations: 2 });
    console.log('结果:', JSON.stringify(hybridResult, null, 2));
  })();
}
