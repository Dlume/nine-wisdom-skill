/**
 * Nine Wisdom - 并行执行引擎
 * 
 * 实现伪并行执行能力，模拟多 Agent 并发工作效果
 * 支持并发技能调用、结果聚合、故障转移
 * 
 * @version 4.0.0
 * @author lobsterai
 */

// ============================================================================
// 并行执行引擎
// ============================================================================

class ParallelEngine {
  constructor(options = {}) {
    this.timeout = options.timeout || 30000;
    this.maxConcurrency = options.maxConcurrency || 5;
    this.failoverChains = options.failoverChains || {};
    this.eventBus = new EventBus();
  }

  /**
   * 并行执行多个任务
   * @param {Array} tasks - 任务数组 [{ skill, input, role, context }]
   * @returns {Promise<Object>} - 聚合结果
   */
  async executeParallel(tasks) {
    console.log(`[并行引擎] 开始执行 ${tasks.length} 个任务`);
    
    // 限制并发数
    const chunks = this.chunkArray(tasks, this.maxConcurrency);
    const allResults = [];

    for (const chunk of chunks) {
      const results = await Promise.allSettled(
        chunk.map(task => this.executeWithRetry(task))
      );
      allResults.push(...results);
    }

    return this.aggregateResults(allResults, tasks);
  }

  /**
   * 带重试的执行
   */
  async executeWithRetry(task, maxRetries = 3) {
    const chain = this.getFailoverChain(task.skill);
    
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      for (const skill of chain) {
        try {
          const result = await this.executeSkill(skill, task.input, {
            timeout: this.timeout,
            context: task.context
          });
          
          this.eventBus.emit('skill:success', {
            skill,
            task,
            result,
            attempt
          });
          
          return {
            success: true,
            skill,
            result,
            role: task.role
          };
        } catch (error) {
          this.eventBus.emit('skill:fail', {
            skill,
            task,
            error,
            attempt
          });
          continue; // 尝试下一个故障转移技能
        }
      }
    }
    
    return {
      success: false,
      skill: task.skill,
      error: `Failed after ${maxRetries} retries`,
      role: task.role
    };
  }

  /**
   * 执行单个技能
   */
  async executeSkill(skillName, input, options = {}) {
    const timeout = options.timeout || this.timeout;
    
    return new Promise((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        reject(new Error(`Skill ${skillName} timed out after ${timeout}ms`));
      }, timeout);

      try {
        // 这里调用实际的技能执行逻辑
        // 在真实实现中，这里会调用 clawdbot 的技能系统
        const result = this.invokeSkill(skillName, input, options.context);
        clearTimeout(timeoutId);
        resolve(result);
      } catch (error) {
        clearTimeout(timeoutId);
        reject(error);
      }
    });
  }

  /**
   * 聚合结果
   */
  aggregateResults(results, tasks) {
    const success = results.filter(r => r.status === 'fulfilled' && r.value.success);
    const failed = results.filter(r => r.status === 'rejected' || (r.value && !r.value.success));

    return {
      success: success.length > 0,
      total: results.length,
      successCount: success.length,
      failedCount: failed.length,
      results: success.map(r => r.value),
      errors: failed.map(r => ({
        task: tasks.find(t => t.role === (r.value?.role || 'unknown')),
        error: r.reason || r.value?.error
      })),
      summary: this.generateSummary(success, tasks)
    };
  }

  /**
   * 生成结果摘要
   */
  generateSummary(successResults, tasks) {
    const summary = {};
    
    successResults.forEach(r => {
      const role = r.value.role;
      if (!summary[role]) {
        summary[role] = [];
      }
      summary[role].push(r.value.result);
    });

    return summary;
  }

  /**
   * 获取故障转移链
   */
  getFailoverChain(skillName) {
    // 查找 skill 所属的故障转移链
    for (const [category, chain] of Object.entries(this.failoverChains)) {
      if (chain.includes(skillName)) {
        const index = chain.indexOf(skillName);
        return chain.slice(index); // 返回从当前技能开始的剩余链
      }
    }
    return [skillName]; // 没有配置故障转移，返回自身
  }

  /**
   * 数组分块
   */
  chunkArray(array, size) {
    const chunks = [];
    for (let i = 0; i < array.length; i += size) {
      chunks.push(array.slice(i, i + size));
    }
    return chunks;
  }

  /**
   * 调用技能（占位符，实际由 clawdbot 实现）
   */
  invokeSkill(skillName, input, context) {
    // 在实际实现中，这里会调用 clawdbot 的技能系统
    // 现在返回一个占位符结果
    return {
      skill: skillName,
      input,
      context,
      output: `Skill ${skillName} executed`,
      timestamp: new Date().toISOString()
    };
  }
}

// ============================================================================
// 事件总线
// ============================================================================

class EventBus {
  constructor() {
    this.handlers = {};
  }

  on(event, handler) {
    if (!this.handlers[event]) {
      this.handlers[event] = [];
    }
    this.handlers[event].push(handler);
  }

  off(event, handler) {
    if (this.handlers[event]) {
      this.handlers[event] = this.handlers[event].filter(h => h !== handler);
    }
  }

  emit(event, data) {
    if (this.handlers[event]) {
      this.handlers[event].forEach(handler => {
        try {
          handler(data);
        } catch (error) {
          console.error(`Event handler error for ${event}:`, error);
        }
      });
    }
  }
}

// ============================================================================
// 角色上下文管理
// ============================================================================

class RoleContextManager {
  constructor() {
    this.contexts = {
      '囚牛': { research: [], sources: [], findings: [] },
      '睚眦': { risks: [], challenges: [], counterarguments: [] },
      '嘲风': { strategy: {}, goals: [], roadmap: [] },
      '蒲牢': { warnings: [], qaChecks: [], alerts: [] },
      '狻猊': { tasks: [], progress: {}, deadlines: [] },
      '霸下': { documents: [], archives: [], knowledge: [] },
      '狴犴': { validations: [], verifications: [], compliance: [] },
      '负屃': { edits: [], optimizations: [], versions: [] },
      '螭吻': { deliverables: [], finalChecks: [], outputs: [] }
    };
    this.contextBus = new EventBus();
  }

  /**
   * 获取角色上下文
   */
  getContext(roleName) {
    return this.contexts[roleName] || {};
  }

  /**
   * 更新角色上下文
   */
  updateContext(roleName, data) {
    if (!this.contexts[roleName]) {
      this.contexts[roleName] = {};
    }
    Object.assign(this.contexts[roleName], data);
    this.contextBus.emit('context:updated', { role: roleName, data });
  }

  /**
   * 分享上下文到其他角色
   */
  shareContext(fromRole, toRole, data) {
    this.updateContext(toRole, {
      [`from_${fromRole}`]: data
    });
    this.contextBus.emit('context:shared', { from: fromRole, to: toRole, data });
  }

  /**
   * 广播上下文到所有角色
   */
  broadcastContext(fromRole, data) {
    Object.keys(this.contexts).forEach(role => {
      if (role !== fromRole) {
        this.shareContext(fromRole, role, data);
      }
    });
  }

  /**
   * 获取所有上下文
   */
  getAllContexts() {
    return { ...this.contexts };
  }

  /**
   * 清空角色上下文
   */
  clearContext(roleName) {
    if (this.contexts[roleName]) {
      this.contexts[roleName] = {
        research: [],
        sources: [],
        findings: [],
        risks: [],
        challenges: [],
        counterarguments: [],
        strategy: {},
        goals: [],
        roadmap: [],
        warnings: [],
        qaChecks: [],
        alerts: [],
        tasks: [],
        progress: {},
        deadlines: [],
        documents: [],
        archives: [],
        knowledge: [],
        validations: [],
        verifications: [],
        compliance: [],
        edits: [],
        optimizations: [],
        versions: [],
        deliverables: [],
        finalChecks: [],
        outputs: []
      }[roleName] || {};
    }
  }
}

// ============================================================================
// 导出
// ============================================================================

module.exports = {
  ParallelEngine,
  EventBus,
  RoleContextManager
};
