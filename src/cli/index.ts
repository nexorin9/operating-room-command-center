/**
 * 手术室战情室 CLI 主程序
 * 提供命令行界面用于查询手术室状态、历史记录和统计摘要
 */

import { ORRepository } from '../engine';

const PACKAGE_VERSION = '1.0.0';
const PROGRAM_NAME = 'orcc';

/**
 * CLI 参数解析结果
 */
export interface ParsedArgs {
  command?: string;
  options: Record<string, string | boolean>;
  positional: string[];
}

/**
 * 命令定义
 */
interface Command {
  execute(args: ParsedArgs, repository: ORRepository): Promise<void> | void;
}

/**
 * 解析命令行参数
 */
export function parseArgs(argv: string[]): ParsedArgs {
  const result: ParsedArgs = {
    options: {},
    positional: [],
  };

  let i = 0;
  while (i < argv.length) {
    const arg = argv[i];

    if (arg.startsWith('--')) {
      // Long option: --option or --option=value
      const eqIndex = arg.indexOf('=');
      if (eqIndex !== -1) {
        const key = arg.slice(2, eqIndex);
        result.options[key] = arg.slice(eqIndex + 1);
      } else {
        const key = arg.slice(2);
        // Check if next arg is a value (not starting with -)
        if (i + 1 < argv.length && !argv[i + 1].startsWith('-')) {
          result.options[key] = argv[++i];
        } else {
          result.options[key] = true;
        }
      }
    } else if (arg.startsWith('-') && arg.length > 1) {
      // Short option: -o value or -abc (combined)
      const flags = arg.slice(1);
      if (flags.length === 1) {
        if (i + 1 < argv.length && !argv[i + 1].startsWith('-')) {
          result.options[flags] = argv[++i];
        } else {
          result.options[flags] = true;
        }
      } else {
        // Combined short flags like -abc (all boolean)
        for (const flag of flags) {
          result.options[flag] = true;
        }
      }
    } else if (!arg.startsWith('-')) {
      // Positional argument (command name)
      if (!result.command) {
        result.command = arg;
      } else {
        result.positional.push(arg);
      }
    }
    i++;
  }

  return result;
}

/**
 * 打印帮助信息
 */
export function printHelp(): void {
  console.log(`
${PROGRAM_NAME} - 手术室战情室命令行工具 v${PACKAGE_VERSION}

用法: ${PROGRAM_NAME} [命令] [选项]

命令:
  status              查看所有手术室当前状态
  history             查询历史手术记录
  summary             输出手术统计摘要
  watch               实时监控手术室状态（每5秒刷新）
  help                显示帮助信息

全局选项:
  --help, -h          显示帮助信息
  --version, -v       显示版本号
  --json              以 JSON 格式输出结果

status 命令选项:
  --room <id>         仅显示指定手术室
  --verbose, --detailed 显示详细信息

history 命令选项:
  --from <date>       开始日期（YYYY-MM-DD）
  --to <date>         结束日期（YYYY-MM-DD）
  --room <id>         按手术室过滤
  --status <status>   按状态过滤
  --limit <n>         限制返回条数（默认50）

summary 命令选项:
  --today             显示今日统计
  --yesterday         显示昨日统计
  --month             显示本月统计
  --export <format>   导出格式（csv, json）

watch 命令选项:
  --interval <secs>   刷新间隔秒数（默认5）
  --room <id>         仅监控指定手术室

示例:
  ${PROGRAM_NAME} status                    # 查看所有手术室状态
  ${PROGRAM_NAME} status --json            # 以 JSON 格式查看
  ${PROGRAM_NAME} history --from 2024-01-01 --to 2024-01-31
  ${PROGRAM_NAME} summary --today          # 今日统计
  ${PROGRAM_NAME} watch --interval 10     # 每10秒刷新

更多信息请访问: https://github.com/your-repo/operating-room-command-center
`);
}

/**
 * 打印版本信息
 */
export function printVersion(): void {
  console.log(`${PROGRAM_NAME} v${PACKAGE_VERSION}`);
}

/**
 * 加载命令模块
 */
async function loadCommand(commandName: string): Promise<Command | null> {
  try {
    switch (commandName) {
      case 'status': {
        const { StatusCommand } = await import('./commands/status.js');
        return new StatusCommand();
      }
      case 'history': {
        const { HistoryCommand } = await import('./commands/history.js');
        return new HistoryCommand();
      }
      case 'summary': {
        const { SummaryCommand } = await import('./commands/summary.js');
        return new SummaryCommand();
      }
      case 'watch': {
        const { WatchCommand } = await import('./commands/watch.js');
        return new WatchCommand();
      }
      default:
        return null;
    }
  } catch (error) {
    console.error(`加载命令 '${commandName}' 失败:`, error instanceof Error ? error.message : error);
    return null;
  }
}

/**
 * 主程序入口
 */
export async function main(argv: string[]): Promise<number> {
  const args = parseArgs(argv);

  // 显示帮助
  if (args.options.help || args.options.h) {
    printHelp();
    return 0;
  }

  // 显示版本
  if (args.options.version || args.options.v) {
    printVersion();
    return 0;
  }

  // 初始化仓库
  const repository = new ORRepository();

  // 如果没有指定命令，显示帮助
  if (!args.command) {
    printHelp();
    return 0;
  }

  // 加载并执行命令
  const command = await loadCommand(args.command);
  if (!command) {
    console.error(`未知命令: ${args.command}`);
    console.error(`运行 '${PROGRAM_NAME} help' 查看可用命令`);
    return 1;
  }

  try {
    await command.execute(args, repository);
    return 0;
  } catch (error) {
    console.error(`命令执行失败:`, error instanceof Error ? error.message : error);
    return 1;
  }
}

// 直接运行时的入口
if (require.main === module) {
  const argv = process.argv.slice(2);
  main(argv)
    .then((code) => {
      process.exit(code);
    })
    .catch((error) => {
      console.error('Fatal error:', error);
      process.exit(1);
    });
}

export default main;
