import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateRawSync } from 'node:zlib';
import { asText, checkSheets, checkTable, ExcelLinks, FILL_SCRIPT, LIVE_SCRIPT, READ_SCRIPT, powerShellError, sheetNames, writeWorkbook } from './excel.ts';

test('checkTable keeps strings and finite numbers only', () => {
  assert.deepEqual(checkTable([['A', 1], ['b', 2.5]]), [['A', 1], ['b', 2.5]]);
  assert.throws(() => checkTable([['A', null]]));
  assert.throws(() => checkTable([['A', Number.NaN]]));
  assert.throws(() => checkTable('A'));
  assert.throws(() => checkTable([{ 0: 'A' }]));
});

test('asText stops text being read as a formula', () => {
  assert.equal(asText('=HYPERLINK("x")'), `'=HYPERLINK("x")`);
  assert.equal(asText('+1'), `'+1`);
  assert.equal(asText('-cmd'), `'-cmd`);
  assert.equal(asText('@SUM(A1)'), `'@SUM(A1)`);
  assert.equal(asText('Wall'), 'Wall');
  assert.equal(asText(-3), -3);
});

const locked = async () => {
  throw Object.assign(new Error('busy'), { code: 'EBUSY' });
};
const missing = async (): Promise<Uint8Array> => {
  throw Object.assign(new Error('missing'), { code: 'ENOENT' });
};

/** A zip holding only xl/workbook.xml, stored or deflated: all sheetNames reads. */
function workbookZip(sheets: string[], deflate = false): Uint8Array {
  const name = Buffer.from('xl/workbook.xml');
  const xml = Buffer.from(`<workbook xmlns="x"><sheets>${sheets.map((s, i) => `<sheet name="${s.replace(/&/g, '&amp;')}" sheetId="${i + 1}"/>`).join('')}</sheets></workbook>`);
  const data = deflate ? deflateRawSync(xml) : xml;
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(deflate ? 8 : 0, 8);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(xml.length, 22);
  local.writeUInt16LE(name.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(deflate ? 8 : 0, 10);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(xml.length, 24);
  central.writeUInt16LE(name.length, 28);
  central.writeUInt32LE(0, 42);
  const centralAt = local.length + name.length + data.length;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length + name.length, 12);
  end.writeUInt32LE(centralAt, 16);
  return new Uint8Array(Buffer.concat([local, name, data, central, name, end]));
}

test('sheetNames reads the sheets of an .xlsx', () => {
  assert.deepEqual(sheetNames(workbookZip(['Markups'])), ['Markups']);
  assert.deepEqual(sheetNames(workbookZip(['Markups', 'Totals & notes'], true)), ['Markups', 'Totals & notes']);
  assert.equal(sheetNames(new Uint8Array([1, 2, 3])), null);
});

const never = async () => assert.fail('not expected');

test('writeWorkbook replaces a new workbook, or one holding only its sheet', async () => {
  for (const read of [missing, async () => workbookZip(['Markups'])]) {
    const wrote: string[] = [];
    const how = await writeWorkbook('C:/x/Plan.xlsx', new Uint8Array([1]), [['A']], 'Markups', { read, write: async (p) => void wrote.push(p), run: never });
    assert.equal(how, 'file');
    assert.deepEqual(wrote, ['C:/x/Plan.xlsx']);
  }
});

test('writeWorkbook writes into the open workbook when the file is locked', async () => {
  let input: Record<string, unknown> | null = null;
  const how = await writeWorkbook('C:/x/Plan.xlsx', new Uint8Array([1]), [['Subject', 'Length'], ['=1+1', 2]], 'Markups', {
    read: async () => workbookZip(['Markups']),
    write: locked,
    run: async (script, json) => {
      assert.equal(script, LIVE_SCRIPT);
      input = JSON.parse(json);
      return 'ok';
    },
  });
  assert.equal(how, 'live');
  assert.deepEqual(input, { path: 'C:/x/Plan.xlsx', name: 'Plan.xlsx', sheet: 'Markups', cols: 2, openIfClosed: false, rows: [['Subject', 'Length'], ["'=1+1", 2]] });
});

test('writeWorkbook never replaces a workbook the person added sheets to', async () => {
  for (const read of [async () => workbookZip(['Markups', 'Totals']), async () => new Uint8Array([9, 9]), locked]) {
    let input: Record<string, unknown> | null = null;
    const how = await writeWorkbook('C:/x/Plan.xlsx', new Uint8Array([1]), [['A']], 'Markups', {
      read,
      write: async () => assert.fail('the file must not be replaced'),
      run: async (_script, json) => {
        input = JSON.parse(json);
        return 'ok';
      },
    });
    assert.equal(how, 'live');
    assert.equal(input!.openIfClosed, true);
  }
});

test('writeWorkbook explains why the workbook could not be updated', async () => {
  const fail = (answer: string) => writeWorkbook('C:/x/Plan.xlsx', new Uint8Array(), [['A']], 'Markups', { read: missing, write: locked, run: async () => answer });
  await assert.rejects(fail('busy'), /Excel is busy/);
  await assert.rejects(fail('read-only'), /read-only/);
  await assert.rejects(fail('not-open'), /another program/);
  await assert.rejects(fail('error: boom'), /boom/);
});

test('writeWorkbook passes on failures other than a lock', async () => {
  await assert.rejects(
    writeWorkbook('C:/x/Plan.xlsx', new Uint8Array(), [['A']], 'Markups', {
      read: missing,
      write: async () => {
        throw Object.assign(new Error('gone'), { code: 'ENOENT' });
      },
      run: never,
    }),
    /could not be saved: gone/,
  );
});

test('the script only matches a workbook by name when it is a OneDrive one', () => {
  assert.match(LIVE_SCRIPT, /FullName -match '\^https\?:\/\/' -and/);
  assert.doesNotMatch(LIVE_SCRIPT, /\| ConvertFrom-Json/);
});

test('ExcelLinks hands out IDs, never paths, and drops anything odd it is given', () => {
  const links = new ExcelLinks({ 'xl-0123456789abcdef': 'C:/a.xlsx', bad: 'C:/b.xlsx', 'xl-fedcba9876543210': 'C:/c.exe' });
  assert.equal(links.path('xl-0123456789abcdef'), 'C:/a.xlsx');
  assert.throws(() => links.path('bad'));
  assert.throws(() => links.path('xl-fedcba9876543210'));
  const id = links.add('C:/d.xlsx');
  assert.match(id, /^xl-[0-9a-f]{16}$/);
  assert.equal(links.add('C:/d.xlsx'), id);
  assert.equal(links.path(id), 'C:/d.xlsx');
});

test('checkSheets accepts a few named tables and refuses the rest', () => {
  assert.deepEqual(checkSheets(undefined), []);
  assert.deepEqual(checkSheets([{ name: 'Quantities', table: [['A', 1]] }]), [{ name: 'Quantities', table: [['A', 1]] }]);
  assert.throws(() => checkSheets([{ name: 'a/b', table: [['A']] }]));
  assert.throws(() => checkSheets([{ name: 'x'.repeat(32), table: [['A']] }]));
  assert.throws(() => checkSheets([{ name: 'Q', table: 'A' }]));
  assert.throws(() => checkSheets('Q'));
});

test('writeWorkbook writes extra sheets live, and replaces a file holding only its own sheets', async () => {
  const extra = [{ name: 'Quantities', table: [['Item', 'Qty'], ['=x', 2]] }];
  let input: Record<string, unknown> | null = null;
  const how = await writeWorkbook(
    'C:/x/Plan.xlsx',
    new Uint8Array([1]),
    [['A']],
    'Markups',
    {
      read: async () => workbookZip(['Markups', 'Quantities']),
      write: locked,
      run: async (_script, json) => {
        input = JSON.parse(json);
        return 'ok';
      },
    },
    extra,
  );
  assert.equal(how, 'live');
  assert.equal(input!.openIfClosed, false);
  assert.deepEqual(input!.extra, [{ sheet: 'Quantities', cols: 2, rows: [['Item', 'Qty'], ["'=x", 2]] }]);
  assert.match(LIVE_SCRIPT, /foreach \(\$t in \$targets\)/);
  const wrote: string[] = [];
  const file = await writeWorkbook('C:/x/Plan.xlsx', new Uint8Array([1]), [['A']], 'Markups', { read: async () => workbookZip(['Markups', 'Quantities']), write: async (p) => void wrote.push(p), run: never }, extra);
  assert.equal(file, 'file');
  // Without the extra sheet the workbook is no longer only ours, so it is updated through Excel.
  let live = false;
  await writeWorkbook('C:/x/Plan.xlsx', new Uint8Array([1]), [['A']], 'Markups', {
    read: async () => workbookZip(['Markups', 'Quantities']),
    write: never,
    run: async () => {
      live = true;
      return 'ok';
    },
  });
  assert.ok(live);
});

test('Excel\'s Application object is only reached through IDispatch, and closing it never fails the script', () => {
  for (const script of [READ_SCRIPT, LIVE_SCRIPT, FILL_SCRIPT]) {
    // No early-bound call on the Application object ($xl, $hidden): PowerShell casts it to the interop
    // _Application, which fails on a PC with a stale Office type library registration (setting a
    // property throws, reading Workbooks gives nothing, so an open workbook is never found).
    assert.doesNotMatch(script, /\$(xl|hidden)\.\w/);
    assert.ok(script.includes("function Get-Xl($app, $name) { return ,([System.__ComObject].InvokeMember($name, [Reflection.BindingFlags]::GetProperty, $null, $app, $null)) }"));
    assert.ok(script.includes("try { [void][System.__ComObject].InvokeMember('Quit', $call, $null, $app, $null) } catch { }"));
    assert.ok(script.includes("if ($book) { try { [void][System.__ComObject].InvokeMember('Close', $call, $null, $book, @($false)) } catch { } }"));
    assert.ok(script.includes('try { [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($app) } catch { }'));
  }
  assert.ok(READ_SCRIPT.includes("$books = Get-Xl $xl 'Workbooks'") && LIVE_SCRIPT.includes("$books = Get-Xl $xl 'Workbooks'"));
  assert.ok(LIVE_SCRIPT.includes("$book = (Get-Xl $hidden 'Workbooks').Open($in['path'], 0, $false)"));
  assert.ok(LIVE_SCRIPT.includes('} finally {\n  if ($hidden) { Close-Excel $hidden $book $hiddenPid }\n}'));
  assert.ok(FILL_SCRIPT.includes('} finally {\n  if ($xl) { Close-Excel $xl $book $xlPid }\n}'));
});

test('an Excel the script started is stopped when it is still running after Quit', () => {
  // On a PC with a stale Office registration Excel stays running after Quit; each sync of a closed
  // workbook would leave one more behind. Only the process the script started, and only an EXCEL.
  assert.ok(LIVE_SCRIPT.includes('$hidden = New-Object -ComObject Excel.Application\n    $hiddenPid = Get-XlPid $hidden'));
  assert.ok(FILL_SCRIPT.includes('if ($xl) { $xlPid = Get-XlPid $xl }'));
  for (const script of [LIVE_SCRIPT, FILL_SCRIPT]) {
    assert.ok(script.includes("[void][RedcolumnXl.Win]::GetWindowThreadProcessId([IntPtr][long](Get-Xl $app 'Hwnd'), [ref]$id)"));
    assert.ok(script.includes("if ($p.ProcessName -eq 'EXCEL' -and -not $p.WaitForExit(5000)) { $p.Kill() }"));
  }
  // The read script never starts an Excel, so it never stops one.
  assert.doesNotMatch(READ_SCRIPT, /Close-Excel \$|Get-XlPid \$|New-Object -ComObject/);
});

test('powerShellError keeps the message of a CLIXML error and drops progress and location lines', () => {
  // As Windows PowerShell writes a failed script's error to stderr: a progress record, then the
  // error's lines, each ending in an encoded CR LF (_x000D__x000A_), with XML entities.
  const clixml =
    '#< CLIXML\r\n<Objs Version="1.1.0.1" xmlns="http://schemas.microsoft.com/powershell/2004/04">' +
    '<Obj S="progress" RefId="0"><TN RefId="0"><T>System.Management.Automation.PSCustomObject</T><T>System.Object</T></TN>' +
    '<MS><I64 N="SourceId">1</I64><PR N="Record"><AV>Preparing modules for first use.</AV><AI>0</AI><Nil /><PI>-1</PI><PC>-1</PC><T>Completed</T><SR>-1</SR><SD> </SD></PR></MS></Obj>' +
    '<S S="Error">Exception calling "Quit" with "0" argument(s): "Unable to cast_x000D__x000A_</S>' +
    '<S S="Error">COM object &amp; fail.&quot;_x000D__x000A_</S>' +
    '<S S="Error">At line:187 char:5_x000D__x000A_</S>' +
    '<S S="Error">+     $hidden.Quit()_x000D__x000A_</S>' +
    '<S S="Error">+ CategoryInfo          : NotSpecified: (:) [], ParentContainsErrorRecordException_x000D__x000A_</S></Objs>';
  // The two message lines, decoded (&amp; is &, &quot; is "), joined with a space; the rest dropped.
  assert.equal(powerShellError(clixml), 'Exception calling "Quit" with "0" argument(s): "Unable to cast COM object & fail."');
  assert.equal(powerShellError('  plain text\n'), 'plain text');
  assert.equal(powerShellError(''), '');
});
