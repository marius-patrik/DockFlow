import type { SheetTheme } from '@dockflow/lib/sheet-model';

export const EFFECT_STYLES: Record<SheetTheme['effects'], string> = {
  office:
    '<a:effectStyle><a:effectLst/></a:effectStyle>' +
    '<a:effectStyle><a:effectLst><a:outerShdw blurRad="38100" dist="19050" dir="5400000" algn="ctr" rotWithShape="0"><a:srgbClr val="000000"><a:alpha val="40000"/></a:srgbClr></a:outerShdw></a:effectLst></a:effectStyle>' +
    '<a:effectStyle><a:effectLst><a:outerShdw blurRad="57150" dist="19050" dir="5400000" algn="ctr" rotWithShape="0"><a:srgbClr val="000000"><a:alpha val="35000"/></a:srgbClr></a:outerShdw></a:effectLst></a:effectStyle>',
  subtle:
    '<a:effectStyle><a:effectLst/></a:effectStyle>' +
    '<a:effectStyle><a:effectLst/></a:effectStyle>' +
    '<a:effectStyle><a:effectLst><a:outerShdw blurRad="19050" dist="9525" dir="5400000" algn="ctr" rotWithShape="0"><a:srgbClr val="000000"><a:alpha val="25000"/></a:srgbClr></a:outerShdw></a:effectLst></a:effectStyle>',
  moderate:
    '<a:effectStyle><a:effectLst><a:outerShdw blurRad="38100" dist="19050" dir="5400000" algn="ctr" rotWithShape="0"><a:srgbClr val="000000"><a:alpha val="40000"/></a:srgbClr></a:outerShdw></a:effectLst></a:effectStyle>' +
    '<a:effectStyle><a:effectLst><a:outerShdw blurRad="57150" dist="28575" dir="5400000" algn="ctr" rotWithShape="0"><a:srgbClr val="000000"><a:alpha val="40000"/></a:srgbClr></a:outerShdw></a:effectLst></a:effectStyle>' +
    '<a:effectStyle><a:effectLst><a:outerShdw blurRad="76200" dist="38100" dir="5400000" algn="ctr" rotWithShape="0"><a:srgbClr val="000000"><a:alpha val="45000"/></a:srgbClr></a:outerShdw><a:reflection blurRad="6350" stA="50000" endA="300" endPos="90000" dir="5400000" sy="-100000" algn="bl" rotWithShape="0"/></a:effectLst></a:effectStyle>',
  intense:
    '<a:effectStyle><a:effectLst><a:outerShdw blurRad="57150" dist="28575" dir="5400000" algn="ctr" rotWithShape="0"><a:srgbClr val="000000"><a:alpha val="50000"/></a:srgbClr></a:outerShdw></a:effectLst></a:effectStyle>' +
    '<a:effectStyle><a:effectLst><a:outerShdw blurRad="76200" dist="38100" dir="5400000" algn="ctr" rotWithShape="0"><a:srgbClr val="000000"><a:alpha val="55000"/></a:srgbClr></a:outerShdw><a:reflection blurRad="6350" stA="60000" endA="300" endPos="90000" dir="5400000" sy="-100000" algn="bl" rotWithShape="0"/></a:effectLst></a:effectStyle>' +
    '<a:effectStyle><a:effectLst><a:outerShdw blurRad="95250" dist="57150" dir="5400000" algn="ctr" rotWithShape="0"><a:srgbClr val="000000"><a:alpha val="60000"/></a:srgbClr></a:outerShdw><a:reflection blurRad="6350" stA="70000" endA="300" endPos="90000" dir="5400000" sy="-100000" algn="bl" rotWithShape="0"/></a:effectLst></a:effectStyle>',
};
