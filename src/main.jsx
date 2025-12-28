import React, { useState, useRef } from 'react';
import { PDFDocument } from 'pdf-lib';
import { Document, Page, pdfjs } from 'react-pdf';
import Draggable from 'react-draggable';
import SignatureCanvas from 'react-signature-canvas';

// --- THE FIX: USE A SPECIFIC, STABLE WORKER URL ---
pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.worker.min.js`;

function App() {
  const [pdfFile, setPdfFile] = useState(null);
  const [pdfBytes, setPdfBytes] = useState(null);
  const [numPages, setNumPages] = useState(null);
  const [pageWidth, setPageWidth] = useState(600); // Default width

  const [signatureURL, setSignatureURL] = useState(null);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [error, setError] = useState(null); // To show errors on screen

  const sigCanvasRef = useRef({});

  // 1. UPLOAD HANDLING
  const onFileChange = async (e) => {
    try {
      const file = e.target.files[0];
      if (file) {
        const buffer = await file.arrayBuffer();
        setPdfBytes(buffer);
        setPdfFile(file);
        setError(null);
      }
    } catch (err) {
      setError('Failed to load PDF: ' + err.message);
    }
  };

  // 2. CAPTURE SIGNATURE
  const saveSignature = () => {
    if (sigCanvasRef.current.isEmpty()) {
      alert('Please sign first!');
      return;
    }
    setSignatureURL(
      sigCanvasRef.current.getTrimmedCanvas().toDataURL('image/png')
    );
    setIsDialogOpen(false);
    setPosition({ x: 50, y: 50 });
  };

  // 3. DOWNLOAD LOGIC
  const downloadSignedPDF = async () => {
    try {
      if (!pdfBytes || !signatureURL) return;

      const pdfDoc = await PDFDocument.load(pdfBytes);
      const pages = pdfDoc.getPages();
      const firstPage = pages[0];

      // Math to convert screen pixels to PDF pixels
      const { width: pdfWidth, height: pdfHeight } = firstPage.getSize();

      // We assume the PDF is rendered at 'pageWidth' (approximate for mobile)
      // For precise enterprise apps, we would measure the DOM element dynamically
      const scaleFactor = pdfWidth / pageWidth;

      const pngImage = await pdfDoc.embedPng(signatureURL);
      const pngDims = pngImage.scale(0.3 * scaleFactor); // Scale signature

      // Y-axis flip (PDFs start at bottom-left)
      const pdfX = position.x * scaleFactor;
      const pdfY = pdfHeight - position.y * scaleFactor - pngDims.height;

      firstPage.drawImage(pngImage, {
        x: pdfX,
        y: pdfY,
        width: pngDims.width,
        height: pngDims.height,
      });

      const modifiedPdfBytes = await pdfDoc.save();
      const blob = new Blob([modifiedPdfBytes], { type: 'application/pdf' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `signed-${pdfFile.name}`;
      link.click();
    } catch (err) {
      setError('Download failed: ' + err.message);
    }
  };

  // Handle PDF Load Success to get page width
  const onDocumentLoadSuccess = ({ numPages }) => {
    setNumPages(numPages);
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-800 flex flex-col items-center">
      {/* HEADER */}
      <div className="w-full bg-white border-b p-4 flex justify-between items-center shadow-sm sticky top-0 z-20">
        <h1 className="font-bold text-lg">
          Docu<span className="text-blue-600">Free</span>
        </h1>

        {/* FILE INPUT */}
        {!pdfFile && (
          <label className="bg-blue-600 text-white text-sm px-3 py-2 rounded shadow cursor-pointer">
            Upload PDF
            <input
              type="file"
              className="hidden"
              accept="application/pdf"
              onChange={onFileChange}
            />
          </label>
        )}

        {/* FINISH BUTTON */}
        {pdfFile && signatureURL && (
          <button
            onClick={downloadSignedPDF}
            className="bg-green-600 text-white text-sm px-3 py-2 rounded shadow"
          >
            Download
          </button>
        )}
      </div>

      {/* ERROR MESSAGE (If screen goes blank, this might show why) */}
      {error && (
        <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative mt-4">
          <strong className="font-bold">Error: </strong>
          <span className="block sm:inline">{error}</span>
        </div>
      )}

      {/* WORKSPACE */}
      <div className="flex-1 w-full max-w-2xl p-4 relative bg-slate-200 mt-2 overflow-auto">
        {!pdfFile ? (
          <div className="text-center text-slate-400 mt-10">
            Upload a PDF to start
          </div>
        ) : (
          <div
            className="relative shadow-xl bg-white mx-auto"
            style={{ width: 'fit-content' }}
          >
            {/* THE PDF VIEWER */}
            <Document
              file={pdfBytes}
              onLoadSuccess={onDocumentLoadSuccess}
              onLoadError={(e) => setError('PDF Load Error: ' + e.message)}
              loading={<div className="p-10">Loading PDF...</div>}
            >
              <Page
                pageNumber={1}
                width={Math.min(window.innerWidth - 40, 600)} // Responsive width for mobile
                onLoadSuccess={(page) => setPageWidth(page.width)}
                renderTextLayer={false}
                renderAnnotationLayer={false}
              />
            </Document>

            {/* THE DRAGGABLE SIGNATURE */}
            {signatureURL && (
              <Draggable
                bounds="parent"
                position={position}
                onStop={(e, data) => setPosition({ x: data.x, y: data.y })}
              >
                <div className="absolute top-0 left-0 cursor-move border-2 border-blue-500 border-dashed bg-blue-50/30 p-1 z-10">
                  <img
                    src={signatureURL}
                    alt="Signature"
                    className="h-10 pointer-events-none"
                  />
                </div>
              </Draggable>
            )}
          </div>
        )}
      </div>

      {/* CREATE SIGNATURE BUTTON */}
      {pdfFile && !signatureURL && (
        <button
          onClick={() => setIsDialogOpen(true)}
          className="fixed bottom-6 right-6 bg-blue-600 text-white p-4 rounded-full shadow-lg z-30 font-bold"
        >
          🖊️ Sign
        </button>
      )}

      {/* SIGNATURE POPUP */}
      {isDialogOpen && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-2xl w-full max-w-sm p-4">
            <h3 className="font-bold mb-2">Draw Signature</h3>
            <div className="border bg-slate-50 rounded mb-4 h-40">
              <SignatureCanvas
                ref={sigCanvasRef}
                canvasProps={{ className: 'w-full h-full' }}
              />
            </div>
            <div className="flex justify-between">
              <button
                onClick={() => sigCanvasRef.current.clear()}
                className="text-red-500 px-4 py-2"
              >
                Clear
              </button>
              <button
                onClick={saveSignature}
                className="bg-blue-600 text-white px-6 py-2 rounded"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
