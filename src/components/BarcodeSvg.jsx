import React, { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';

export default function BarcodeSvg({ value, height = 34, width = 1.5, fontSize = 11, displayValue = true, className = '' }) {
  const svgRef = useRef(null);

  useEffect(() => {
    if (!svgRef.current || !value) return;
    try {
      JsBarcode(svgRef.current, String(value), {
        format: 'CODE128',
        width,
        height,
        displayValue,
        fontSize,
        margin: 2,
        background: 'transparent',
        lineColor: '#0f172a'
      });
    } catch {
      // ignore invalid barcode chars
    }
  }, [value, height, width, fontSize, displayValue]);

  if (!value) return null;
  return <svg ref={svgRef} className={className} />;
}
