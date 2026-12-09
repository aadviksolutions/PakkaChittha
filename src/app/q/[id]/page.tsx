import React from 'react';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db/prisma';
import { verifyShortShareSig } from '@/lib/whatsapp/shareTokens';
import { amountToWordsIndian } from '@/lib/billing/numberToWords';
import { AlertCircle, ShieldCheck } from 'lucide-react';
import { PrintButton } from '@/app/invoices/[id]/print/PrintButton';

export const dynamic = 'force-dynamic';

export default async function PublicQuotationViewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ s?: string }>;
}) {
  const { id } = await params;
  const { s } = await searchParams;

  if (!s) {
    return (
      <div className="min-h-screen bg-[#fcfbf9] flex items-center justify-center p-4 font-sans">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 shadow-sm text-center space-y-3">
          <AlertCircle className="w-10 h-10 text-amber-600 mx-auto" />
          <h1 className="text-base font-bold text-slate-900">Missing Access Signature</h1>
          <p className="text-xs text-slate-600 leading-relaxed">
            This quotation requires a valid share link from the business.
          </p>
        </div>
      </div>
    );
  }

  const quotation = await prisma.quotation.findUnique({
    where: { id },
    include: {
      business: true,
      items: true,
    },
  });

  if (!quotation) {
    notFound();
  }

  const isValid = verifyShortShareSig(s, 'QUOTATION', id, quotation.businessId);
  if (!isValid) {
    return (
      <div className="min-h-screen bg-[#fcfbf9] flex items-center justify-center p-4 font-sans">
        <div className="max-w-md w-full bg-white border border-rose-200 rounded-xl p-8 shadow-sm text-center space-y-3">
          <AlertCircle className="w-10 h-10 text-rose-600 mx-auto" />
          <h1 className="text-base font-bold text-slate-900">Quotation Access Denied</h1>
          <p className="text-xs text-slate-500 leading-relaxed">
            This link is invalid. Please request an updated quotation link from{' '}
            <strong>{quotation.businessName}</strong>.
          </p>
        </div>
      </div>
    );
  }

  const amountInWords = amountToWordsIndian(quotation.total);
  const effectiveLogo = quotation.businessLogoUrl || quotation.business?.logoUrl;

  return (
    <div className="min-h-screen bg-slate-100 py-6 sm:py-8 px-2 sm:px-4 print:p-0 print:bg-white text-slate-900 font-sans">
      <div className="max-w-4xl mx-auto mb-4 flex flex-col sm:flex-row items-center justify-between gap-3 no-print px-2">
        <div className="inline-flex items-center gap-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <span>Verified Quotation from {quotation.businessName}</span>
        </div>
        <PrintButton />
      </div>

      <div className="max-w-4xl mx-auto bg-white border border-slate-200 rounded-xl shadow-sm p-5 sm:p-8 print:border-0 print:shadow-none space-y-6">
        <div className="flex flex-col sm:flex-row justify-between gap-4 border-b border-slate-200 pb-5">
          <div className="flex items-start gap-3">
            {effectiveLogo && (
              <img src={effectiveLogo} alt={quotation.businessName} className="h-12 w-12 object-contain rounded-lg border border-slate-200 p-1" />
            )}
            <div>
              <h1 className="text-lg font-black text-slate-900 uppercase">{quotation.businessName}</h1>
              {quotation.businessAddress && (
                <p className="text-xs text-slate-600 mt-0.5 max-w-sm">{quotation.businessAddress}</p>
              )}
              {quotation.businessGstin && (
                <p className="text-xs font-mono font-semibold text-slate-700 mt-0.5">GSTIN: {quotation.businessGstin}</p>
              )}
            </div>
          </div>
          <div className="sm:text-right">
            <span className="inline-block px-2.5 py-0.5 rounded bg-slate-900 text-white text-[10px] font-bold uppercase tracking-wider">
              QUOTATION / ESTIMATE
            </span>
            <p className="text-base font-black text-slate-900 mt-1">{quotation.quotationNumber}</p>
            <p className="text-xs text-slate-600">
              Date: {new Date(quotation.quotationDate).toLocaleDateString('en-IN')}
            </p>
            <p className="text-xs text-slate-600">
              Valid Until: {new Date(quotation.validUntil).toLocaleDateString('en-IN')}
            </p>
          </div>
        </div>

        <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 text-xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1">Prepared For</span>
          <p className="font-bold text-slate-900 text-sm">{quotation.customerName}</p>
          <p className="text-slate-600">Mobile: {quotation.customerMobile}</p>
          {quotation.customerBillingAddress && <p className="text-slate-600">{quotation.customerBillingAddress}</p>}
          {quotation.customerGstin && <p className="font-mono text-slate-700">GSTIN: {quotation.customerGstin}</p>}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-900 text-white">
                <th className="p-2.5 rounded-tl-lg">#</th>
                <th className="p-2.5">Description</th>
                <th className="p-2.5 text-right">Qty</th>
                <th className="p-2.5 text-right">Rate</th>
                <th className="p-2.5 text-right">Tax</th>
                <th className="p-2.5 text-right rounded-tr-lg">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {quotation.items.map((it, idx) => (
                <tr key={it.id}>
                  <td className="p-2.5 text-slate-500">{idx + 1}</td>
                  <td className="p-2.5 font-semibold text-slate-900">{it.description}</td>
                  <td className="p-2.5 text-right">{it.quantity} {it.unit}</td>
                  <td className="p-2.5 text-right">₹{it.rate.toFixed(2)}</td>
                  <td className="p-2.5 text-right">{it.taxRate}%</td>
                  <td className="p-2.5 text-right font-bold">₹{it.lineTotal.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col sm:flex-row justify-between gap-4 pt-3 border-t border-slate-200 text-xs">
          <div className="space-y-1 max-w-md">
            <p className="text-[11px] text-slate-500 font-semibold">Amount in Words:</p>
            <p className="font-bold text-slate-800">{amountInWords}</p>
            {quotation.notes && (
              <p className="text-slate-600 pt-2"><strong>Notes:</strong> {quotation.notes}</p>
            )}
            {quotation.termsAndConditions && (
              <p className="text-slate-600"><strong>Terms:</strong> {quotation.termsAndConditions}</p>
            )}
          </div>
          <div className="w-full sm:w-64 space-y-1.5 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span>₹{quotation.subtotal.toFixed(2)}</span>
            </div>
            {quotation.discountTotal > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Discount</span>
                <span>-₹{quotation.discountTotal.toFixed(2)}</span>
              </div>
            )}
            {quotation.taxTotal > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>GST Tax</span>
                <span>₹{quotation.taxTotal.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between font-black text-sm text-slate-900 pt-2 border-t border-slate-200">
              <span>Grand Total</span>
              <span>₹{quotation.total.toFixed(2)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
