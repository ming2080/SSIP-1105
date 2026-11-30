/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 环境监测 · 气体检测表格批量导入模态框 (GasBatchImportModal)
 * 支持上传 .xlsx / .xls / .csv 格式的气体检测记录表格，
 * 自动识别列头、校验数值并判定合规结论，预览后一键导入作业票台账。
 */

import React, { useState, useMemo, useRef } from 'react';
import {
  X,
  UploadCloud,
  FileSpreadsheet,
  Download,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Check,
  Trash2,
  Plus,
  UserCog,
  ClipboardPaste
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  ConfinedSpacePermit,
  GasCheckRecordItem,
  GAS_TESTER_ROLES,
  formatLocalDateTime
} from '@/src/data/confinedSpacePermitData';

interface GasBatchImportModalProps {
  isOpen: boolean;
  permit: ConfinedSpacePermit | null;
  permits?: ConfinedSpacePermit[];
  currentUser?: { username: string; role: string; name: string };
  onClose: () => void;
  onImportRecords: (records: GasCheckRecordItem[], mode: 'append' | 'replace', targetPermit?: ConfinedSpacePermit) => void;
}

type CheckType = GasCheckRecordItem['checkType'];
type ImportSourceTab = 'file' | 'manual';

interface ParsedGasRow {
  rowId: string;
  rowIndex: number;
  checkType: CheckType;
  cabinName: string;
  o2Percent: number;
  combustibleGasLel: number;
  h2sPpm: number;
  coPpm: number;
  testerName: string;
  testerRole: string;
  instrumentNo: string;
  testTime: string;
  conclusion: 'qualified' | 'unqualified';
  status: 'valid' | 'error';
  errorMessage?: string;
  selected: boolean;
}

const CHECK_TYPE_LABEL: Record<CheckType, { text: string; badgeClass: string }> = {
  initial: {
    text: '初始检测',
    badgeClass: 'bg-blue-50 text-blue-700 border border-blue-200'
  },
  routine: {
    text: '2小时复测',
    badgeClass: 'bg-emerald-50 text-emerald-700 border border-emerald-200'
  },
  after_interruption: {
    text: '2小时复测',
    badgeClass: 'bg-emerald-50 text-emerald-700 border border-emerald-200'
  }
};

function normalizeHeader(h: unknown): string {
  return String(h ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s_\-()（）*:%/%₂]/g, '')
    .replace(/o2/g, 'o2')
    .replace(/h2s/g, 'h2s');
}

function parseCheckType(raw: unknown): CheckType {
  const val = String(raw ?? '').trim().toLowerCase();
  if (!val) return 'initial';
  if (val.includes('复测') || val.includes('routine') || val.includes('2小时') || val.includes('过程') || val.includes('重检')) {
    return 'routine';
  }
  return 'initial';
}

function parseNumeric(raw: unknown): number | null {
  if (raw === null || raw === undefined || String(raw).trim() === '') return null;
  const cleaned = String(raw).trim().replace(/%|ppm/gi, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export function GasBatchImportModal({
  isOpen,
  permit,
  permits,
  currentUser,
  onClose,
  onImportRecords
}: GasBatchImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [sourceTab, setSourceTab] = useState<ImportSourceTab>('file');
  const [selectedPermitId, setSelectedPermitId] = useState<string>(permit?.id || '');
  const [fileName, setFileName] = useState<string>('');
  const [uploadError, setUploadError] = useState<string>('');
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [importMode, setImportMode] = useState<'append' | 'replace'>('append');
  const [parsedRows, setParsedRows] = useState<ParsedGasRow[]>([]);

  // 多角色执行默认值
  const [defaultTesterRole, setDefaultTesterRole] = useState<string>('专职气体检测员');
  const [defaultTesterName, setDefaultTesterName] = useState<string>(
    currentUser?.name || '郑立明'
  );
  const [defaultInstrumentNo, setDefaultInstrumentNo] = useState<string>(
    permit?.gasChecks?.[0]?.instrumentNo || 'DET-GAS-4IN1-008'
  );

  // 手工批量填报行与快速文本粘贴
  const [pasteText, setPasteText] = useState<string>('');
  const [manualRows, setManualRows] = useState<ParsedGasRow[]>([]);

  const permitOptions = useMemo<ConfinedSpacePermit[]>(() => {
    const list = permits && permits.length > 0 ? permits : permit ? [permit] : [];
    return list.filter(
      p =>
        (permit && p.id === permit.id) ||
        p.status === 'draft' ||
        p.status === 'pending_approval' ||
        p.status === 'approved' ||
        p.status === 'working'
    );
  }, [permits, permit]);

  const activePermit = useMemo<ConfinedSpacePermit | null>(
    () => permit || permitOptions.find(p => p.id === selectedPermitId) || permitOptions[0] || null,
    [permit, permitOptions, selectedPermitId]
  );

  const maxLelLimit = useMemo(() => {
    if (!activePermit) return 5.0;
    if (activePermit.specialOperations.coating) return 10.0;
    if (
      activePermit.specialOperations.gasCutting ||
      activePermit.specialOperations.manualArcWelding ||
      activePermit.specialOperations.argonArcWelding ||
      activePermit.specialOperations.co2Welding
    ) {
      return 1.0;
    }
    return 5.0;
  }, [activePermit]);

  const activeRows = sourceTab === 'file' ? parsedRows : manualRows;

  const stats = useMemo(() => {
    const total = activeRows.length;
    const valid = activeRows.filter(r => r.status === 'valid').length;
    const error = activeRows.filter(r => r.status === 'error').length;
    const selected = activeRows.filter(r => r.selected && r.status === 'valid').length;
    const qualified = activeRows.filter(r => r.selected && r.status === 'valid' && r.conclusion === 'qualified').length;
    const unqualified = activeRows.filter(r => r.selected && r.status === 'valid' && r.conclusion === 'unqualified').length;
    return { total, valid, error, selected, qualified, unqualified };
  }, [activeRows]);

  const evaluateConclusion = (o2: number, lel: number, h2s: number, co: number): 'qualified' | 'unqualified' => {
    const isValid = o2 >= 19.5 && o2 <= 23.5 && lel <= maxLelLimit && h2s <= 6.0 && co <= 15.0;
    return isValid ? 'qualified' : 'unqualified';
  };

  const handleCreateManualBlankRow = (presetPoint?: string) => {
    if (!activePermit) return;
    const nowTime = formatLocalDateTime(new Date());
    const nextIdx = manualRows.length + 1;
    const o2 = 20.8;
    const lel = 0.2;
    const h2s = 0;
    const co = 2;
    const row: ParsedGasRow = {
      rowId: `MAN-${Date.now()}-${nextIdx}`,
      rowIndex: nextIdx,
      checkType: activePermit.status === 'working' ? 'routine' : 'initial',
      cabinName: presetPoint || `${activePermit.confinedSpaceName}-手工测点${nextIdx}`,
      o2Percent: o2,
      combustibleGasLel: lel,
      h2sPpm: h2s,
      coPpm: co,
      testerName: defaultTesterName.trim() || '检测员',
      testerRole: defaultTesterRole,
      instrumentNo: defaultInstrumentNo.trim() || 'DET-GAS-4IN1-008',
      testTime: nowTime,
      conclusion: evaluateConclusion(o2, lel, h2s, co),
      status: 'valid',
      selected: true
    };
    setManualRows(prev => [...prev, row]);
  };

  const handleUpdateManualRow = (rowId: string, patch: Partial<ParsedGasRow>) => {
    setManualRows(prev =>
      prev.map(row => {
        if (row.rowId !== rowId) return row;
        const merged = { ...row, ...patch };
        merged.conclusion = evaluateConclusion(
          merged.o2Percent,
          merged.combustibleGasLel,
          merged.h2sPpm,
          merged.coPpm
        );
        return merged;
      })
    );
  };

  const handleRemoveManualRow = (rowId: string) => {
    setManualRows(prev =>
      prev.filter(r => r.rowId !== rowId).map((r, i) => ({ ...r, rowIndex: i + 1 }))
    );
  };

  const handleParsePasteText = () => {
    if (!activePermit || !pasteText.trim()) return;
    const lines = pasteText
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(Boolean);
    const nowTime = formatLocalDateTime(new Date());
    const parsed: ParsedGasRow[] = [];
    lines.forEach((line, idx) => {
      const cols = line.split(/[\t,，]+/).map(c => c.trim());
      if (cols.length < 5) return;
      // 支持格式：测点, 氧气, 可燃气, H2S, CO [, 检测人, 执行角色, 检测类型]
      const o2 = parseNumeric(cols[1]) ?? 20.8;
      const lel = parseNumeric(cols[2]) ?? 0.2;
      const h2s = parseNumeric(cols[3]) ?? 0;
      const co = parseNumeric(cols[4]) ?? 2;
      const tester = cols[5] || defaultTesterName.trim() || '检测员';
      const role = cols[6] || defaultTesterRole;
      const checkType = cols[7] ? parseCheckType(cols[7]) : activePermit.status === 'working' ? 'routine' : 'initial';
      parsed.push({
        rowId: `PASTE-${Date.now()}-${idx}`,
        rowIndex: manualRows.length + parsed.length + 1,
        checkType,
        cabinName: cols[0] || `${activePermit.confinedSpaceName}-手工导入测点${idx + 1}`,
        o2Percent: o2,
        combustibleGasLel: lel,
        h2sPpm: h2s,
        coPpm: co,
        testerName: tester,
        testerRole: role,
        instrumentNo: defaultInstrumentNo.trim() || 'DET-GAS-4IN1-008',
        testTime: nowTime,
        conclusion: evaluateConclusion(o2, lel, h2s, co),
        status: 'valid',
        selected: true
      });
    });
    if (parsed.length > 0) {
      setManualRows(prev => [...prev, ...parsed]);
      setPasteText('');
      setUploadError('');
    } else {
      setUploadError('粘贴文本格式未识别：每行至少包含“测点部位, O₂, LEL, H₂S, CO”（支持空格/Tab/逗号分隔）。');
    }
  };

  const handleDownloadTemplate = () => {
    if (!activePermit) return;
    const nowTime = formatLocalDateTime(new Date());
    const tester = defaultTesterName.trim() || currentUser?.name || '郑立明';
    const role = defaultTesterRole || '专职气体检测员';
    const instrument = defaultInstrumentNo.trim() || activePermit.gasChecks?.[0]?.instrumentNo || 'DET-GAS-4IN1-008';

    const headers = [
      '检测类型',
      '采样测点/舱室部位',
      '氧气O2(%)',
      '可燃气LEL(%)',
      '硫化氢H2S(ppm)',
      '一氧化碳CO(ppm)',
      '检测人员',
      '执行角色',
      '检测仪器编号',
      '检测时间'
    ];

    const sampleRows = [
      headers,
      ['初始检测', `${activePermit.confinedSpaceName} - 进出舱口/垂直上层点`, 20.9, 0.0, 0.0, 2, tester, role, instrument, nowTime],
      ['初始检测', `${activePermit.confinedSpaceName} - 舱室结构中心/垂直中层点`, 20.8, 0.2, 0.0, 3, tester, role, instrument, nowTime],
      ['初始检测', `${activePermit.confinedSpaceName} - 舱底低洼汇流/垂直下层点`, 20.8, 0.3, 0.1, 4, tester, role, instrument, nowTime],
      ['初始检测', `${activePermit.confinedSpaceName} - 主进出口气流近端点`, 20.9, 0.0, 0.0, 2, tester, '现场安全员', instrument, nowTime],
      ['初始检测', `${activePermit.confinedSpaceName} - 盲端纵桁隔舱远端死角点`, 20.7, 0.4, 0.0, 5, tester, '专职监护人', instrument, nowTime]
    ];

    const ws = XLSX.utils.aoa_to_sheet(sampleRows);
    ws['!cols'] = [
      { wch: 14 },
      { wch: 36 },
      { wch: 14 },
      { wch: 15 },
      { wch: 16 },
      { wch: 16 },
      { wch: 16 },
      { wch: 18 },
      { wch: 20 },
      { wch: 18 }
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '气体检测导入模板');
    XLSX.writeFile(wb, `气体检测记录导入模板_${activePermit.permitNo}.xlsx`);
  };

  const parseSheetRows = (rawRows: unknown[][]) => {
    const nonEmptyRows = rawRows.filter(row =>
      Array.isArray(row) && row.some(cell => String(cell ?? '').trim() !== '')
    );

    if (nonEmptyRows.length === 0) {
      setUploadError('上传的表格为空，请检查文件内容或下载标准模板后重新上传。');
      setParsedRows([]);
      return;
    }

    // 查找表头行（优先在前3行匹配包含氧气/可燃气/测点关键词的行）
    let headerIdx = 0;
    for (let i = 0; i < Math.min(3, nonEmptyRows.length); i++) {
      const joined = nonEmptyRows[i].map(c => normalizeHeader(c)).join('|');
      if (
        joined.includes('氧气') ||
        joined.includes('o2') ||
        joined.includes('可燃') ||
        joined.includes('lel') ||
        joined.includes('测点') ||
        joined.includes('舱室')
      ) {
        headerIdx = i;
        break;
      }
    }

    const headerCells = nonEmptyRows[headerIdx].map(normalizeHeader);
    const findCol = (keywords: string[], fallbackIndex: number): number => {
      const idx = headerCells.findIndex(h => keywords.some(kw => h.includes(kw)));
      return idx >= 0 ? idx : fallbackIndex;
    };

    const findOptionalCol = (keywords: string[]): number => {
      return headerCells.findIndex(h => keywords.some(kw => h.includes(kw)));
    };

    const roleColIdx = findOptionalCol(['执行角色', '角色', '岗位', 'role']);
    const hasExplicitRoleCol = roleColIdx >= 0;

    const colMap = {
      checkType: findCol(['检测类型', '类型', 'checktype'], 0),
      cabinName: findCol(['测点', '舱室', '部位', '采样', 'cabin'], 1),
      o2: findCol(['氧气', 'o2'], 2),
      lel: findCol(['可燃', 'lel'], 3),
      h2s: findCol(['硫化氢', 'h2s'], 4),
      co: findCol(['一氧化碳', 'co'], 5),
      tester: findCol(['检测人', '人员', 'tester'], 6),
      testerRole: roleColIdx,
      instrument: findCol(['仪器', '编号', 'instrument'], hasExplicitRoleCol ? 8 : 7),
      testTime: findCol(['时间', 'time'], hasExplicitRoleCol ? 9 : 8)
    };

    const dataRows = nonEmptyRows.slice(headerIdx + 1);
    if (dataRows.length === 0) {
      setUploadError('表格仅包含表头，未检测到可导入的数据行。');
      setParsedRows([]);
      return;
    }

    const defaultTester = defaultTesterName.trim() || currentUser?.name || activePermit?.guardian || '郑立明';
    const defaultInstrument = defaultInstrumentNo.trim() || activePermit?.gasChecks?.[0]?.instrumentNo || 'DET-GAS-4IN1-008';
    const defaultTime = formatLocalDateTime(new Date());

    const mapped: ParsedGasRow[] = dataRows.map((row, idx) => {
      const getVal = (col: number) => (col >= 0 && col < row.length ? row[col] : '');

      const checkType = parseCheckType(getVal(colMap.checkType));
      const rawCabin = String(getVal(colMap.cabinName) ?? '').trim();
      const cabinName = rawCabin || `${activePermit?.confinedSpaceName || '受限舱室'}-表格导入测点${idx + 1}`;

      const o2Val = parseNumeric(getVal(colMap.o2));
      const lelVal = parseNumeric(getVal(colMap.lel));
      const h2sVal = parseNumeric(getVal(colMap.h2s));
      const coVal = parseNumeric(getVal(colMap.co));

      const missingFields: string[] = [];
      if (o2Val === null) missingFields.push('氧气(O₂)');
      if (lelVal === null) missingFields.push('可燃气(LEL)');
      if (h2sVal === null) missingFields.push('硫化氢(H₂S)');
      if (coVal === null) missingFields.push('一氧化碳(CO)');

      const hasError = missingFields.length > 0;
      const o2 = o2Val ?? 0;
      const lel = lelVal ?? 0;
      const h2s = h2sVal ?? 0;
      const co = coVal ?? 0;

      const testerName = String(getVal(colMap.tester) ?? '').trim() || defaultTester;
      const testerRole =
        (colMap.testerRole >= 0 ? String(getVal(colMap.testerRole) ?? '').trim() : '') ||
        defaultTesterRole;
      const instrumentNo = String(getVal(colMap.instrument) ?? '').trim() || defaultInstrument;
      const testTime = String(getVal(colMap.testTime) ?? '').trim() || defaultTime;

      return {
        rowId: `IMPORT-${Date.now()}-${idx}`,
        rowIndex: idx + 1,
        checkType,
        cabinName,
        o2Percent: o2,
        combustibleGasLel: lel,
        h2sPpm: h2s,
        coPpm: co,
        testerName,
        testerRole,
        instrumentNo,
        testTime,
        conclusion: hasError ? 'unqualified' : evaluateConclusion(o2, lel, h2s, co),
        status: hasError ? 'error' : 'valid',
        errorMessage: hasError ? `缺少或格式错误：${missingFields.join('、')}` : undefined,
        selected: !hasError
      };
    });

    setUploadError('');
    setParsedRows(mapped);
  };

  const processFile = (file: File) => {
    const isSupported = /\.(xlsx|xls|csv)$/i.test(file.name);
    if (!isSupported) {
      setUploadError('文件格式不支持：请上传 .xlsx、.xls 或 .csv 格式的表格文件。');
      return;
    }

    setFileName(file.name);
    setUploadError('');

    const isCsv = /\.csv$/i.test(file.name);
    const reader = new FileReader();

    reader.onload = (event) => {
      try {
        let workbook: XLSX.WorkBook;
        if (isCsv) {
          const text = String(event.target?.result ?? '');
          workbook = XLSX.read(text, { type: 'string' });
        } else {
          const buffer = event.target?.result as ArrayBuffer;
          workbook = XLSX.read(buffer, { type: 'array' });
        }
        const firstSheet = workbook.SheetNames[0];
        if (!firstSheet) {
          setUploadError('未在文件中找到有效的工作表。');
          setParsedRows([]);
          return;
        }
        const worksheet = workbook.Sheets[firstSheet];
        const rawRows: unknown[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '', raw: false });
        parseSheetRows(rawRows);
      } catch (err) {
        console.error('Failed to parse spreadsheet:', err);
        setUploadError('表格解析失败，请确认文件未损坏且为有效的 Excel 或 CSV 文件。');
        setParsedRows([]);
      }
    };

    if (isCsv) {
      reader.readAsText(file, 'utf-8');
    } else {
      reader.readAsArrayBuffer(file);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const handleToggleRow = (rowId: string) => {
    const updater = (prev: ParsedGasRow[]) =>
      prev.map(r => (r.rowId === rowId && r.status === 'valid' ? { ...r, selected: !r.selected } : r));
    if (sourceTab === 'file') {
      setParsedRows(updater);
    } else {
      setManualRows(updater);
    }
  };

  const handleToggleAll = () => {
    const selectable = activeRows.filter(r => r.status === 'valid');
    const allSelected = selectable.length > 0 && selectable.every(r => r.selected);
    const updater = (prev: ParsedGasRow[]) =>
      prev.map(r => (r.status === 'valid' ? { ...r, selected: !allSelected } : r));
    if (sourceTab === 'file') {
      setParsedRows(updater);
    } else {
      setManualRows(updater);
    }
  };

  const handleClearFile = () => {
    setFileName('');
    setUploadError('');
    setParsedRows([]);
  };

  const handleConfirmImport = () => {
    if (!activePermit) {
      setUploadError('请先选择要导入的关联作业票！');
      return;
    }
    const validSelected = activeRows.filter(r => r.selected && r.status === 'valid');
    if (validSelected.length === 0) return;

    const newRecords: GasCheckRecordItem[] = validSelected.map((r, idx) => ({
      id: `GC-IMP-${Date.now().toString().slice(-6)}-${idx + 1}`,
      cabinName: r.cabinName,
      combustibleGasLel: r.combustibleGasLel,
      o2Percent: r.o2Percent,
      h2sPpm: r.h2sPpm,
      coPpm: r.coPpm,
      testerName: r.testerName,
      testerRole: r.testerRole || defaultTesterRole,
      testTime: r.testTime,
      conclusion: r.conclusion,
      instrumentNo: r.instrumentNo,
      checkType: r.checkType
    }));

    onImportRecords(newRecords, importMode, activePermit);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4 overflow-y-auto animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-5xl overflow-hidden my-6 max-h-[92vh] flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        {/* 顶部标题栏 */}
        <div className="px-6 py-4 bg-gradient-to-r from-slate-900 via-slate-900 to-cyan-950 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-cyan-600 flex items-center justify-center shadow-xs">
              <FileSpreadsheet className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold tracking-tight">气体检测手工批量导入</h3>
                {activePermit && (
                  <span className="text-[11px] bg-cyan-500/20 text-cyan-200 border border-cyan-400/40 px-2 py-0.5 rounded-full font-mono">
                    {activePermit.permitNo}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                支持多种角色执行检测后通过 Excel/CSV 导入或手工批量录入，保存至「{activePermit?.confinedSpaceName || '作业票'}」检测明细表
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!activePermit}
              onClick={handleDownloadTemplate}
              className="px-3 py-1.5 bg-white/10 hover:bg-white/20 disabled:opacity-50 text-white border border-white/20 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-cyan-300" />
              <span>下载导入模板</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 主体内容区 */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {/* 关联作业票 + 默认执行角色配置条 */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
            {!permit && permitOptions.length > 0 && (
              <div className="md:col-span-4">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  关联作业票 <span className="text-red-500">*</span>
                </label>
                <select
                  value={activePermit?.id || ''}
                  onChange={e => setSelectedPermitId(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900"
                >
                  {permitOptions.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.permitNo} · {p.confinedSpaceName}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className={!permit && permitOptions.length > 0 ? 'md:col-span-3' : 'md:col-span-4'}>
              <label className="text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
                <UserCog className="w-3.5 h-3.5 text-blue-600" />
                <span>默认检测执行角色</span>
              </label>
              <select
                value={defaultTesterRole}
                onChange={e => setDefaultTesterRole(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900"
              >
                {GAS_TESTER_ROLES.map(r => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>

            <div className={!permit && permitOptions.length > 0 ? 'md:col-span-3' : 'md:col-span-4'}>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">默认检测人姓名</label>
              <input
                type="text"
                value={defaultTesterName}
                onChange={e => setDefaultTesterName(e.target.value)}
                placeholder="输入检测人姓名"
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
              />
            </div>

            <div className={!permit && permitOptions.length > 0 ? 'md:col-span-2' : 'md:col-span-4'}>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">检测仪器编号</label>
              <input
                type="text"
                value={defaultInstrumentNo}
                onChange={e => setDefaultInstrumentNo(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono text-xs"
              />
            </div>
          </div>

          {/* 导入方式切换 */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setSourceTab('file');
                  setUploadError('');
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  sourceTab === 'file'
                    ? 'bg-white text-cyan-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <UploadCloud className="w-3.5 h-3.5" />
                <span>Excel / CSV 表格上传导入</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSourceTab('manual');
                  setUploadError('');
                  if (manualRows.length === 0 && activePermit) {
                    handleCreateManualBlankRow(`${activePermit.confinedSpaceName} - 上层/进风口点`);
                  }
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  sourceTab === 'manual'
                    ? 'bg-white text-cyan-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span>手工批量填报 / 粘贴导入</span>
              </button>
            </div>

            <div className="text-[11px] text-slate-500">
              若表格/行内未单独指定角色，将自动应用上方「默认检测执行角色」
            </div>
          </div>

          {sourceTab === 'file' ? (
            <>
          {/* 文件上传拖拽区 */}
          <div
            onDragOver={e => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-6 text-center transition-all cursor-pointer ${
              isDragging
                ? 'border-cyan-500 bg-cyan-50/70'
                : 'border-slate-300 hover:border-cyan-400 bg-slate-50/70 hover:bg-cyan-50/30'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileChange}
              className="hidden"
            />
            <div className="flex flex-col items-center justify-center space-y-2">
              <div className="w-12 h-12 rounded-full bg-cyan-50 text-cyan-600 flex items-center justify-center border border-cyan-200">
                <UploadCloud className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-800">
                  点击选择或拖拽气体检测数据表格至此处上传
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  支持 <span className="font-mono font-semibold text-slate-700">.xlsx / .xls / .csv</span> 格式，表头字段包含：检测类型、采样测点、氧气(O₂)、可燃气(LEL)、硫化氢(H₂S)、一氧化碳(CO)、检测人、执行角色、仪器编号、检测时间
                </p>
              </div>
              {fileName && (
                <div
                  onClick={e => e.stopPropagation()}
                  className="inline-flex items-center gap-2 px-3 py-1 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-mono font-semibold mt-1"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{fileName}</span>
                  <button
                    type="button"
                    onClick={handleClearFile}
                    className="text-slate-400 hover:text-red-600 cursor-pointer"
                    title="移除文件"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
            </>
          ) : (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-slate-800">快速粘贴多行检测数据（可选）或直接在下方增行手工录入</span>
                <button
                  type="button"
                  onClick={() => handleCreateManualBlankRow()}
                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-md font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>手工添加一行测点</span>
                </button>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <textarea
                  rows={2}
                  value={pasteText}
                  onChange={e => setPasteText(e.target.value)}
                  placeholder="粘贴格式示例（逗号或Tab分隔）：1#舱进风口, 20.9, 0.0, 0.0, 2, 郑立明, 专职气体检测员"
                  className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono text-[11px]"
                />
                <button
                  type="button"
                  disabled={!pasteText.trim()}
                  onClick={handleParsePasteText}
                  className="px-3 py-1.5 bg-cyan-600 hover:bg-cyan-700 disabled:bg-slate-300 text-white rounded-lg font-bold text-[11px] shrink-0 cursor-pointer"
                >
                  解析加入明细表
                </button>
              </div>
            </div>
          )}

          {/* 解析错误提示 */}
          {uploadError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 flex items-center gap-2 font-medium">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{uploadError}</span>
            </div>
          )}

          {/* 解析结果与导入策略栏 */}
          {activeRows.length > 0 && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 px-3.5 py-2.5 rounded-xl border border-slate-200">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold text-slate-800">
                    {sourceTab === 'file' ? '解析预览：' : '手工批量明细：'}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700 font-mono">
                    共 {stats.total} 条
                  </span>
                  <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold">
                    可导入 {stats.selected} 条（合格 {stats.qualified} / 超标 {stats.unqualified}）
                  </span>
                  {stats.error > 0 && (
                    <span className="px-2 py-0.5 rounded bg-red-50 border border-red-200 text-red-700 font-semibold">
                      异常 {stats.error} 条（已自动跳过）
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 bg-white p-1 rounded-lg border border-slate-200">
                  <span className="text-[11px] text-slate-500 px-1.5 font-medium">导入方式：</span>
                  <button
                    type="button"
                    onClick={() => setImportMode('append')}
                    className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer transition-colors ${
                      importMode === 'append'
                        ? 'bg-cyan-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    追加至现有明细表
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportMode('replace')}
                    className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer transition-colors ${
                      importMode === 'replace'
                        ? 'bg-cyan-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    覆盖替换当前明细表
                  </button>
                </div>
              </div>

              {/* 数据预览 / 手工录入表格 */}
              <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                <div className="overflow-x-auto max-h-72">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-slate-100 text-slate-600 border-b border-slate-200 text-[11px]">
                      <tr>
                        <th className="py-2 px-3 w-9 text-center">
                          <input
                            type="checkbox"
                            checked={stats.valid > 0 && stats.selected === stats.valid}
                            onChange={handleToggleAll}
                            disabled={stats.valid === 0}
                            className="rounded border-slate-300 text-cyan-600 cursor-pointer"
                          />
                        </th>
                        <th className="py-2 px-2 w-10 text-center">行</th>
                        <th className="py-2 px-2.5 whitespace-nowrap">检测类型</th>
                        <th className="py-2 px-2.5">采样测点 / 舱室部位</th>
                        <th className="py-2 px-2.5 whitespace-nowrap">氧气(O₂)</th>
                        <th className="py-2 px-2.5 whitespace-nowrap">可燃气(LEL)</th>
                        <th className="py-2 px-2.5 whitespace-nowrap">H₂S</th>
                        <th className="py-2 px-2.5 whitespace-nowrap">CO</th>
                        <th className="py-2 px-2.5">执行角色 / 检测人</th>
                        <th className="py-2 px-2.5 whitespace-nowrap">检测时间</th>
                        <th className="py-2 px-2.5 whitespace-nowrap text-center">判定结论</th>
                        {sourceTab === 'manual' && <th className="py-2 px-2 w-10 text-center">删</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-[11px]">
                      {activeRows.map(row => {
                        const typeMeta = CHECK_TYPE_LABEL[row.checkType];
                        return (
                          <tr
                            key={row.rowId}
                            className={row.status === 'error' ? 'bg-red-50/50' : 'hover:bg-slate-50'}
                          >
                            <td className="py-2 px-3 text-center">
                              <input
                                type="checkbox"
                                checked={row.selected}
                                disabled={row.status === 'error'}
                                onChange={() => handleToggleRow(row.rowId)}
                                className="rounded border-slate-300 text-cyan-600 cursor-pointer disabled:opacity-40"
                              />
                            </td>
                            <td className="py-2 px-2 text-center font-mono text-slate-400">{row.rowIndex}</td>
                            <td className="py-2 px-2.5 whitespace-nowrap">
                              {sourceTab === 'manual' ? (
                                <select
                                  value={row.checkType}
                                  onChange={e =>
                                    handleUpdateManualRow(row.rowId, { checkType: e.target.value as CheckType })
                                  }
                                  className="px-1.5 py-1 bg-white border border-slate-300 rounded text-[11px]"
                                >
                                  <option value="initial">初始检测</option>
                                  <option value="routine">2小时复测</option>
                                </select>
                              ) : (
                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${typeMeta.badgeClass}`}>
                                  {typeMeta.text}
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-2.5 font-medium text-slate-800">
                              {sourceTab === 'manual' ? (
                                <input
                                  type="text"
                                  value={row.cabinName}
                                  onChange={e => handleUpdateManualRow(row.rowId, { cabinName: e.target.value })}
                                  className="w-40 px-1.5 py-1 bg-white border border-slate-300 rounded text-[11px]"
                                />
                              ) : (
                                row.cabinName
                              )}
                            </td>
                            <td className="py-2 px-2.5 font-mono font-semibold text-slate-800">
                              {sourceTab === 'manual' ? (
                                <input
                                  type="number"
                                  step="0.1"
                                  value={row.o2Percent}
                                  onChange={e =>
                                    handleUpdateManualRow(row.rowId, { o2Percent: Number(e.target.value) })
                                  }
                                  className="w-16 px-1.5 py-1 bg-white border border-slate-300 rounded text-[11px] font-mono"
                                />
                              ) : row.status === 'error' ? (
                                '-'
                              ) : (
                                `${row.o2Percent}%`
                              )}
                            </td>
                            <td className="py-2 px-2.5 font-mono font-semibold text-slate-800">
                              {sourceTab === 'manual' ? (
                                <input
                                  type="number"
                                  step="0.1"
                                  value={row.combustibleGasLel}
                                  onChange={e =>
                                    handleUpdateManualRow(row.rowId, { combustibleGasLel: Number(e.target.value) })
                                  }
                                  className="w-16 px-1.5 py-1 bg-white border border-slate-300 rounded text-[11px] font-mono"
                                />
                              ) : row.status === 'error' ? (
                                '-'
                              ) : (
                                `${row.combustibleGasLel}%`
                              )}
                            </td>
                            <td className="py-2 px-2.5 font-mono text-slate-700">
                              {sourceTab === 'manual' ? (
                                <input
                                  type="number"
                                  step="0.1"
                                  value={row.h2sPpm}
                                  onChange={e =>
                                    handleUpdateManualRow(row.rowId, { h2sPpm: Number(e.target.value) })
                                  }
                                  className="w-14 px-1.5 py-1 bg-white border border-slate-300 rounded text-[11px] font-mono"
                                />
                              ) : row.status === 'error' ? (
                                '-'
                              ) : (
                                `${row.h2sPpm} ppm`
                              )}
                            </td>
                            <td className="py-2 px-2.5 font-mono text-slate-700">
                              {sourceTab === 'manual' ? (
                                <input
                                  type="number"
                                  step="1"
                                  value={row.coPpm}
                                  onChange={e => handleUpdateManualRow(row.rowId, { coPpm: Number(e.target.value) })}
                                  className="w-14 px-1.5 py-1 bg-white border border-slate-300 rounded text-[11px] font-mono"
                                />
                              ) : row.status === 'error' ? (
                                '-'
                              ) : (
                                `${row.coPpm} ppm`
                              )}
                            </td>
                            <td className="py-2 px-2.5">
                              {sourceTab === 'manual' ? (
                                <div className="flex items-center gap-1">
                                  <select
                                    value={row.testerRole}
                                    onChange={e =>
                                      handleUpdateManualRow(row.rowId, { testerRole: e.target.value })
                                    }
                                    className="px-1.5 py-1 bg-white border border-slate-300 rounded text-[10px]"
                                  >
                                    {GAS_TESTER_ROLES.map(r => (
                                      <option key={r.value} value={r.value}>
                                        {r.label}
                                      </option>
                                    ))}
                                  </select>
                                  <input
                                    type="text"
                                    value={row.testerName}
                                    onChange={e =>
                                      handleUpdateManualRow(row.rowId, { testerName: e.target.value })
                                    }
                                    className="w-20 px-1.5 py-1 bg-white border border-slate-300 rounded text-[11px]"
                                  />
                                </div>
                              ) : (
                                <>
                                  <div className="flex items-center gap-1.5">
                                    <span className="px-1.5 py-0.2 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-semibold">
                                      {row.testerRole}
                                    </span>
                                    <span className="text-slate-800">{row.testerName}</span>
                                  </div>
                                  <div className="text-[10px] font-mono text-slate-400">{row.instrumentNo}</div>
                                </>
                              )}
                            </td>
                            <td className="py-2 px-2.5 font-mono text-slate-600 whitespace-nowrap">{row.testTime}</td>
                            <td className="py-2 px-2.5 text-center whitespace-nowrap">
                              {row.status === 'error' ? (
                                <span
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-700 border border-red-200"
                                  title={row.errorMessage}
                                >
                                  <AlertTriangle className="w-3 h-3" />
                                  数据异常
                                </span>
                              ) : row.conclusion === 'qualified' ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  <CheckCircle2 className="w-3 h-3" />
                                  合格
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                  <AlertTriangle className="w-3 h-3" />
                                  超标
                                </span>
                              )}
                            </td>
                            {sourceTab === 'manual' && (
                              <td className="py-2 px-2 text-center">
                                <button
                                  type="button"
                                  onClick={() => handleRemoveManualRow(row.rowId)}
                                  className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                                  title="删除该行"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>

        {/* 底部操作栏 */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
          <div className="text-[11px] text-slate-500">
            判定限值：O₂ 19.5%~23.5% · 可燃气 ≤{maxLelLimit}%LEL · H₂S ≤6ppm · CO ≤15ppm
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              取消
            </button>

            <button
              type="button"
              disabled={stats.selected === 0}
              onClick={handleConfirmImport}
              className="px-5 py-1.5 text-xs font-bold text-white bg-cyan-600 hover:bg-cyan-700 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>确认导入 ({stats.selected} 条)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
