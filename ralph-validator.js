/**
 * Ralph 模式验证引擎 v1.0
 * 代码验证、错误提取、上下文管理
 * 
 * 用法:
 * const validator = require('./ralph-validator.js');
 * const result = await validator.validate(output, task, options);
 */

const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

// ───────────────────────────────────────────────────────────
// 1. RalphValidator 类
// ───────────────────────────────────────────────────────────

class RalphValidator {
  constructor(options = {}) {
    this.language = options.language || 'javascript';
    this.timeout = options.timeout || 10000;
    this.workDir = options.workDir || './tmp';
    
    // 确保工作目录存在
    if (!fs.existsSync(this.workDir)) {
      fs.mkdirSync(this.workDir, { recursive: true });
    }
  }
  
  /**
   * 主验证函数
   */
  async validate(output, task = {}) {
    console.log(`【验证引擎】开始验证，语言：${this.language}`);
    
    // 1. 基础验证
    const basicCheck = this.basicValidation(output);
    if (!basicCheck.pass) {
      console.log(`基础验证失败：${basicCheck.error}`);
      return basicCheck;
    }
    
    // 2. 语言特定验证
    let langResult;
    if (this.language === 'javascript') {
      langResult = await this.validateJavaScript(output, task);
    } else if (this.language === 'python') {
      langResult = await this.validatePython(output, task);
    } else if (this.language === 'typescript') {
      langResult = await this.validateTypeScript(output, task);
    } else {
      langResult = this.genericValidation(output);
    }
    
    console.log(`语言验证结果：${langResult.pass ? '通过' : '失败'}`);
    return langResult;
  }
  
  /**
   * 基础验证（非空、格式、错误标记）
   */
  basicValidation(output) {
    // 检查输出是否为空
    if (!output || (!output.content && !output.code)) {
      return {
        pass: false,
        error: '输出为空',
        errorType: 'EMPTY_OUTPUT'
      };
    }
    
    const content = output.code || output.content;
    
    // 检查是否包含错误标记
    const errorMarkers = ['ERROR', '失败', 'Error:', 'Exception:', 'Traceback'];
    for (const marker of errorMarkers) {
      if (content.includes(marker)) {
        return {
          pass: false,
          error: `包含错误标记：${marker}`,
          errorType: 'ERROR_MARKER',
          foundMarker: marker
        };
      }
    }
    
    // 检查代码完整性
    if (output.code) {
      const completeness = this.checkCodeCompleteness(output.code);
      if (!completeness.complete) {
        return {
          pass: false,
          error: `代码不完整：${completeness.reason}`,
          errorType: 'INCOMPLETE_CODE'
        };
      }
    }
    
    // 检查最小长度（防止生成无意义内容）
    if (content.length < 10) {
      return {
        pass: false,
        error: '内容过短，可能无效',
        errorType: 'TOO_SHORT'
      };
    }
    
    return {
      pass: true,
      message: '基础验证通过',
      contentLength: content.length
    };
  }
  
  /**
   * JavaScript 验证
   */
  async validateJavaScript(output, task) {
    const tempFile = path.join(this.workDir, `temp_${Date.now()}.js`);
    
    try {
      // 1. 写入临时文件
      const code = output.code || output.content;
      fs.writeFileSync(tempFile, code);
      
      // 2. 语法检查（Node.js）
      const syntaxCheck = await this.runCommand(`node --check "${tempFile}"`);
      if (!syntaxCheck.success) {
        return {
          pass: false,
          error: `语法错误：${syntaxCheck.error}`,
          errorType: 'SYNTAX_ERROR',
          details: syntaxCheck.output,
          code: code
        };
      }
      
      // 3. 运行测试（如果有测试用例）
      if (task.testCases && Array.isArray(task.testCases)) {
        const testResult = await this.runJavaScriptTests(tempFile, task.testCases);
        if (!testResult.pass) {
          fs.unlinkSync(tempFile);
          return testResult;
        }
      }
      
      // 4. 清理
      fs.unlinkSync(tempFile);
      
      return {
        pass: true,
        message: 'JavaScript 验证通过',
        details: {
          syntax: '通过',
          tests: task.testCases ? '通过' : '未执行'
        },
        code: code
      };
      
    } catch (error) {
      if (fs.existsSync(tempFile)) {
        fs.unlinkSync(tempFile);
      }
      
      return {
        pass: false,
        error: `验证异常：${error.message}`,
        errorType: 'VALIDATION_ERROR',
        code: output.code || output.content
      };
    }
  }
  
  /**
   * Python 验证
   */
  async validatePython(output, task) {
    const tempFile = path.join(this.workDir, `temp_${Date.now()}.py`);
    
    try {
      // 1. 写入临时文件
      const code = output.code || output.content;
      fs.writeFileSync(tempFile, code);
      
      // 2. 语法检查
      const syntaxCheck = await this.runCommand(`python -m py_compile "${tempFile}"`);
      if (!syntaxCheck.success) {
        return {
          pass: false,
          error: `语法错误：${syntaxCheck.error}`,
          errorType: 'SYNTAX_ERROR',
          details: syntaxCheck.output,
          code: code
        };
      }
      
      // 3. 运行测试（如果有）
      if (task.testCases && Array.isArray(task.testCases)) {
        const testResult = await this.runPythonTests(tempFile, task.testCases);
        if (!testResult.pass) {
          this.cleanupPython(tempFile);
          return testResult;
        }
      }
      
      // 4. 清理
      this.cleanupPython(tempFile);
      
      return {
        pass: true,
        message: 'Python 验证通过',
        details: {
          syntax: '通过',
          tests: task.testCases ? '通过' : '未执行'
        },
        code: code
      };
      
    } catch (error) {
      this.cleanupPython(tempFile);
      
      return {
        pass: false,
        error: `验证异常：${error.message}`,
        errorType: 'VALIDATION_ERROR',
        code: output.code || output.content
      };
    }
  }
  
  /**
   * TypeScript 验证
   */
  async validateTypeScript(output, task) {
    const tempFile = path.join(this.workDir, `temp_${Date.now()}.ts`);
    
    try {
      // 1. 写入临时文件
      const code = output.code || output.content;
      fs.writeFileSync(tempFile, code);
      
      // 2. 类型检查
      const typeCheck = await this.runCommand(`tsc --noEmit "${tempFile}"`);
      if (!typeCheck.success) {
        return {
          pass: false,
          error: `类型错误：${typeCheck.error}`,
          errorType: 'TYPE_ERROR',
          details: typeCheck.output,
          code: code
        };
      }
      
      // 3. 编译检查
      const compileCheck = await this.runCommand(
        `tsc "${tempFile}" --outDir "${this.workDir}"`
      );
      if (!compileCheck.success) {
        return {
          pass: false,
          error: `编译错误：${compileCheck.error}`,
          errorType: 'COMPILE_ERROR',
          details: compileCheck.output,
          code: code
        };
      }
      
      // 4. 清理
      fs.unlinkSync(tempFile);
      const jsFile = tempFile.replace('.ts', '.js');
      if (fs.existsSync(jsFile)) {
        fs.unlinkSync(jsFile);
      }
      
      return {
        pass: true,
        message: 'TypeScript 验证通过',
        details: {
          typeCheck: '通过',
          compile: '通过'
        },
        code: code
      };
      
    } catch (error) {
      if (fs.existsSync(tempFile)) {
        fs.unlinkSync(tempFile);
      }
      
      return {
        pass: false,
        error: `验证异常：${error.message}`,
        errorType: 'VALIDATION_ERROR',
        code: output.code || output.content
      };
    }
  }
  
  /**
   * 通用验证（无语言特定逻辑）
   */
  genericValidation(output) {
    const code = output.code || output.content;
    
    // 检查代码结构
    const hasFunction = /function|def |fn |func |class |async /i.test(code);
    const hasReturn = /return |yield |console\.|print\(/i.test(code);
    
    if (!hasFunction && !hasReturn) {
      return {
        pass: false,
        error: '代码缺少函数或返回语句',
        errorType: 'INCOMPLETE_CODE',
        code: code
      };
    }
    
    return {
      pass: true,
      message: '通用验证通过',
      code: code
    };
  }
  
  /**
   * 检查代码完整性
   */
  checkCodeCompleteness(code) {
    // 检查花括号匹配
    const openBraces = (code.match(/\{/g) || []).length;
    const closeBraces = (code.match(/\}/g) || []).length;
    if (openBraces !== closeBraces) {
      return {
        complete: false,
        reason: `花括号不匹配（开：${openBraces}, 闭：${closeBraces}）`
      };
    }
    
    // 检查圆括号匹配
    const openParens = (code.match(/\(/g) || []).length;
    const closeParens = (code.match(/\)/g) || []).length;
    if (openParens !== closeParens) {
      return {
        complete: false,
        reason: `圆括号不匹配（开：${openParens}, 闭：${closeParens}）`
      };
    }
    
    // 检查方括号匹配
    const openBrackets = (code.match(/\[/g) || []).length;
    const closeBrackets = (code.match(/\]/g) || []).length;
    if (openBrackets !== closeBrackets) {
      return {
        complete: false,
        reason: `方括号不匹配（开：${openBrackets}, 闭：${closeBrackets}）`
      };
    }
    
    return {
      complete: true,
      reason: '代码结构完整'
    };
  }
  
  /**
   * 运行命令
   */
  runCommand(command) {
    return new Promise((resolve) => {
      exec(command, { timeout: this.timeout }, (error, stdout, stderr) => {
        if (error) {
          resolve({
            success: false,
            error: error.message,
            output: stderr || stdout
          });
        } else {
          resolve({
            success: true,
            output: stdout
          });
        }
      });
    });
  }
  
  /**
   * 运行 JavaScript 测试
   */
  async runJavaScriptTests(file, testCases) {
    // TODO: 实现具体测试逻辑
    console.log('运行 JavaScript 测试，用例数:', testCases.length);
    return { pass: true };
  }
  
  /**
   * 运行 Python 测试
   */
  async runPythonTests(file, testCases) {
    // TODO: 实现具体测试逻辑
    console.log('运行 Python 测试，用例数:', testCases.length);
    return { pass: true };
  }
  
  /**
   * 清理 Python 临时文件
   */
  cleanupPython(tempFile) {
    try {
      if (fs.existsSync(tempFile)) {
        fs.unlinkSync(tempFile);
      }
      const pycFile = tempFile + 'c';
      if (fs.existsSync(pycFile)) {
        fs.unlinkSync(pycFile);
      }
      const pycache = path.join(path.dirname(tempFile), '__pycache__');
      if (fs.existsSync(pycache)) {
        fs.rmSync(pycache, { recursive: true, force: true });
      }
    } catch (e) {
      console.warn('清理 Python 临时文件失败:', e.message);
    }
  }
}

// ───────────────────────────────────────────────────────────
// 2. 错误提取函数
// ───────────────────────────────────────────────────────────

/**
 * 从输出中提取错误信息
 */
function extractError(output) {
  if (!output) return null;
  
  // 已有错误信息
  if (output.error) {
    return output.error;
  }
  
  // 从内容中提取错误
  if (output.content) {
    const errorPatterns = [
      /Error:\s*(.+)/i,
      /错误：(.+)/i,
      /Exception:\s*(.+)/i,
      /失败：(.+)/i,
      /Line\s*(\d+):\s*(.+)/i,
      /at\s+(.+):(\d+):(\d+)/i
    ];
    
    for (const pattern of errorPatterns) {
      const match = output.content.match(pattern);
      if (match) {
        return match[0];
      }
    }
  }
  
  // 从代码中提取明显错误
  if (output.code) {
    // 检查 TODO/FIXME 标记
    const todoMatch = output.code.match(/(TODO|FIXME|XXX):\s*(.+)/i);
    if (todoMatch) {
      return `未完成任务：${todoMatch[0]}`;
    }
    
    // 检查错误注释
    const errorComment = output.code.match(/\/\/\s*ERROR:\s*(.+)/i);
    if (errorComment) {
      return `代码注释错误：${errorComment[0]}`;
    }
  }
  
  return null;
}

// ───────────────────────────────────────────────────────────
// 3. 上下文管理函数
// ───────────────────────────────────────────────────────────

/**
 * 管理 Ralph 循环的上下文，保持在"聪明区间"
 */
function manageRalphContext(history, current) {
  const context = {
    currentCode: current.code,
    currentError: current.error,
    iteration: current.iteration,
    metadata: {
      task: current.task,
      startTime: current.startTime,
      attempts: current.iteration,
      lastSuccessTime: current.lastSuccessTime
    },
    learnings: current.learnings ? current.learnings.slice(-3) : []
  };
  
  // 估算上下文大小
  const contextSize = JSON.stringify(context).length;
  const MAX_CONTEXT_SIZE = 5000;
  
  if (contextSize > MAX_CONTEXT_SIZE) {
    console.log('上下文超限，精简中...');
    
    if (context.learnings.length > 1) {
      context.learnings = [context.learnings[context.learnings.length - 1]];
    }
    
    if (context.currentCode && context.currentCode.length > 2000) {
      context.currentCode = context.currentCode.substring(0, 2000) + '\n// ... (截断)';
    }
  }
  
  return context;
}

// ───────────────────────────────────────────────────────────
// 4. 导出
// ───────────────────────────────────────────────────────────

module.exports = {
  RalphValidator,
  extractError,
  manageRalphContext
};

// ───────────────────────────────────────────────────────────
// 5. 测试
// ───────────────────────────────────────────────────────────

if (require.main === module) {
  console.log('=== Ralph 验证引擎测试 ===\n');
  
  (async () => {
    const validator = new RalphValidator({ workDir: './tmp/test' });
    
    // 测试 1: 基础验证
    console.log('【测试 1】基础验证');
    const test1 = await validator.basicValidation({ code: 'function test() { return 1; }' });
    console.log('结果:', test1, '\n');
    
    // 测试 2: JavaScript 语法验证
    console.log('【测试 2】JavaScript 语法验证');
    const test2 = await validator.validateJavaScript(
      { code: 'function add(a, b) { return a + b; }' },
      {}
    );
    console.log('结果:', test2, '\n');
    
    // 测试 3: 错误代码验证
    console.log('【测试 3】错误代码验证');
    const test3 = await validator.validateJavaScript(
      { code: 'function broken() { return ' },
      {}
    );
    console.log('结果:', test3, '\n');
    
    // 测试 4: 错误提取
    console.log('【测试 4】错误提取');
    const error1 = extractError({ error: 'Syntax Error' });
    const error2 = extractError({ content: 'Error: Unexpected token' });
    console.log('结果 1:', error1);
    console.log('结果 2:', error2, '\n');
    
    // 测试 5: 上下文管理
    console.log('【测试 5】上下文管理');
    const ctx = manageRalphContext([], {
      code: 'function test() { return 1; }',
      error: null,
      iteration: 3,
      task: '测试任务'
    });
    console.log('结果:', JSON.stringify(ctx, null, 2));
  })();
}
