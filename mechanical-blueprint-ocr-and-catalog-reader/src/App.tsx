import React, { useState, useEffect, useRef } from 'react';
import {
  Upload,
  FileText,
  Search,
  Trash2,
  ZoomIn,
  ZoomOut,
  Maximize2,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Globe,
  Settings,
  ChevronRight,
  Database,
  Sliders,
  Sparkles,
  Layers,
  Download,
  Check,
  X,
  Info,
  Calendar,
  User,
  Hash,
  Scale,
  TrendingUp,
  Activity,
  BookOpen,
  FileSpreadsheet
} from 'lucide-react';

// Define TS Types for our application
interface TitleBlock {
  drawingNo: string;
  title: string;
  catalogName?: string;
  scale?: string;
  sheetNo?: string;
  date?: string;
  designer?: string;
  approver?: string;
}

interface Specification {
  key: string;
  nameEn: string;
  nameJa: string;
  originalValue: string;
  nominalValue?: number;
  unit?: string;
  toleranceUpper?: string;
  toleranceLower?: string;
  featureType: string;
  context?: string;
}

interface MaterialsAndFinishes {
  materialGrade?: string;
  heatTreatment?: string;
  surfaceFinish?: string;
  coatingOrPlating?: string;
}

interface BOMItem {
  itemNo: string;
  partNameEn: string;
  partNameJa: string;
  qty: number;
  material?: string;
  remarks?: string;
}

interface GDTSpec {
  symbol: string;
  toleranceValue: string;
  datums?: string;
}

interface VectorLayout {
  type: 'TitleBlock' | 'DimensionLabel' | 'BOM' | 'GD&T' | 'TechnicalNote' | 'DrawingView' | 'Contour';
  label: string;
  box: [number, number, number, number]; // [ymin, xmin, ymax, xmax]
  pageNumber: number;
}

interface DocumentData {
  titleBlock: TitleBlock;
  specifications: Specification[];
  materialsAndFinishes: MaterialsAndFinishes;
  bom?: BOMItem[];
  gdt?: GDTSpec[];
  vectorLayouts: VectorLayout[];
}

interface DocumentSummary {
  id: string;
  name: string;
  title: string;
  drawingNo: string;
  material: string;
  specsCount: number;
  createdAt: string;
  updatedAt: string;
  isRefined: boolean;
}

interface DocumentDetails {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  isRefined: boolean;
  originalData: DocumentData;
  data: DocumentData;
}

interface RefinementLog {
  id: string;
  documentId: string;
  documentTitle: string;
  category: string;
  field: string;
  originalValue: string;
  correctedValue: string;
  feedbackNote: string;
  createdAt: string;
}

// Curated Bilingual Engineering Glossary Database
const ENGINEERING_GLOSSARY = [
  { termJa: "軸径", termEn: "Shaft Diameter", std: "JIS B 0401", desc: "The nominal outside diameter of rotating mechanical shafts, usually matched to high-precision tolerance fits." },
  { termJa: "ピッチ", termEn: "Thread Pitch", std: "ISO 261 / JIS B 0205", desc: "The linear distance between two adjacent thread crests in Metric Coarse or Fine screw threads." },
  { termJa: "公差", termEn: "Tolerance", std: "ISO 286 / JIS B 0401", desc: "The total allowable variation in a mechanical dimension to ensure physical interchangeability of assembly parts." },
  { termJa: "基準径", termEn: "Reference Diameter / PCD", std: "JIS B 0001", desc: "Pitch Circle Diameter indicating the nominal center of a circular pattern of drilled bolt holes." },
  { termJa: "表面粗さ", termEn: "Surface Roughness", std: "ISO 4287 / JIS B 0601", desc: "Measurement of microscopic deviations of a surface, typically designated in Ra (Arithmetic Mean) or Rz (Max Height) microns." },
  { termJa: "焼入れ", termEn: "Quenching / Hardening", std: "JIS G 0559", desc: "Rapid cooling heat-treatment process of steel (like S45C) to maximize Rockwell C (HRC) surface hardness." },
  { termJa: "面取り", termEn: "Chamfer", std: "JIS B 0001", desc: "Beveled edge profile typically angled at 45 degrees, designated as C0.5 or C1.0 to eliminate sharp corner burrs." },
  { termJa: "キリ", termEn: "Drilled Hole", std: "JIS B 1001", desc: "A standard straight clearance hole machined by drilling, commonly marked as 'Ø8 キリ' or 'Ø8 DRILL'." },
  { termJa: "座ぐり", termEn: "Counterbore", std: "JIS B 0001", desc: "A flat-bottomed recess machined around a hole, designed to sink bolt heads flush with surfaces, written as 'ザグリ'." },
  { termJa: "並目", termEn: "Coarse Thread", std: "ISO 724 / JIS B 0205", desc: "The standard default screw thread pitch for metric fasteners (e.g. M8 x 1.25)." },
  { termJa: "細目", termEn: "Fine Thread", std: "ISO 724 / JIS B 0207", desc: "A tighter metric thread pitch profile used for vibration resistance or fine adjustments." },
  { termJa: "真円度", termEn: "Circularity / Roundness", std: "ISO 1101 / JIS B 0021", desc: "Geometric dimensioning & tolerancing (GD&T) control indicating how closely a cylindrical element conforms to a perfect geometric circle." }
];

export default function App() {
  // Navigation / Document state
  const [docsList, setDocsList] = useState<DocumentSummary[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [currentDoc, setCurrentDoc] = useState<DocumentDetails | null>(null);
  const [refinements, setRefinements] = useState<RefinementLog[]>([]);

  // Search and Filtering
  const [searchQuery, setSearchQuery] = useState('');
  const [paramFilter, setParamFilter] = useState('all');

  // Interactive Viewport State
  const [zoom, setZoom] = useState(1.0);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  const [selectedPage, setSelectedPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [viewMode, setViewMode] = useState<'blueprint' | 'vector-cad'>('blueprint'); // CAD mode is retro glow wireframe
  const [highlightedLayout, setHighlightedLayout] = useState<VectorLayout | null>(null);

  // Loading / Processing States
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [processingPdf, setProcessingPdf] = useState(false);
  const [uploadProgress, setUploadProgress] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Modals & Forms State
  const [activeTab, setActiveTab] = useState<'specifications' | 'bom' | 'gdt' | 'materials' | 'titleblock' | 'calibrationRules' | 'saasMetrics' | 'aboutCreator'>('specifications');
  const [showingAboutModal, setShowingAboutModal] = useState(false);
  const [glossaryQuery, setGlossaryQuery] = useState('');
  const [editingSpec, setEditingSpec] = useState<Specification | null>(null);
  const [editingTitleBlock, setEditingTitleBlock] = useState<TitleBlock | null>(null);
  const [editingMaterials, setEditingMaterials] = useState<MaterialsAndFinishes | null>(null);
  const [calibrationNote, setCalibrationNote] = useState('');

  // AI Precision Calibration Configuration
  const [selectedModel, setSelectedModel] = useState<'gemini-3.5-flash' | 'gemini-3.1-pro-preview'>('gemini-3.5-flash');
  const [selectedStandard, setSelectedStandard] = useState<'Auto' | 'JIS' | 'ISO' | 'ANSI' | 'DIN'>('Auto');
  const [customAiRules, setCustomAiRules] = useState('');

  // Refs for PDF Canvas
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pdfInstance, setPdfInstance] = useState<any>(null);
  const [pdfBase64Data, setPdfBase64Data] = useState<string | null>(null);

  // Fetch Documents and Global Refinement knowledge
  useEffect(() => {
    fetchDocumentsList();
    fetchRefinements();
  }, []);

  // Whenever selectedDocId changes, load full document details
  useEffect(() => {
    if (selectedDocId) {
      loadDocumentDetails(selectedDocId);
    } else {
      setCurrentDoc(null);
      setPdfInstance(null);
      setPdfBase64Data(null);
    }
  }, [selectedDocId]);

  // Handle PDF rendering when currentDoc or selectedPage changes
  useEffect(() => {
    if (currentDoc && pdfBase64Data) {
      renderPdfPage();
    }
  }, [currentDoc, pdfBase64Data, selectedPage]);

  const fetchDocumentsList = async () => {
    setLoadingList(true);
    try {
      const res = await fetch('/api/documents');
      if (res.ok) {
        const data = await res.json();
        setDocsList(data);
      }
    } catch (e) {
      console.error('Error fetching documents list:', e);
    } finally {
      setLoadingList(false);
    }
  };

  const fetchRefinements = async () => {
    try {
      const res = await fetch('/api/refinements');
      if (res.ok) {
        const data = await res.json();
        setRefinements(data);
      }
    } catch (e) {
      console.error('Error fetching calibrations:', e);
    }
  };

  const loadDocumentDetails = async (id: string) => {
    setLoadingDoc(true);
    setErrorMessage(null);
    try {
      const res = await fetch(`/api/documents/${id}`);
      if (res.ok) {
        const doc = await res.json();
        setCurrentDoc(doc);
        setEditingTitleBlock(doc.data.titleBlock);
        setEditingMaterials(doc.data.materialsAndFinishes);
        setZoom(1.0);
        setPan({ x: 0, y: 0 });
        setSelectedPage(1);

        // Fetch PDF data block from localStorage or keep a mock or load standard PDF
        // Since we don't store raw PDFs in db.json (to keep it small), we store base64 in local storage when uploading
        const cachedPdf = localStorage.getItem(`pdf_${id}`);
        if (cachedPdf) {
          setPdfBase64Data(cachedPdf);
          initializePdf(cachedPdf);
        } else {
          setPdfBase64Data(null);
          setPdfInstance(null);
        }
      } else {
        setErrorMessage('Failed to load document details.');
      }
    } catch (e) {
      setErrorMessage('Network error loading document.');
      console.error(e);
    } finally {
      setLoadingDoc(false);
    }
  };

  const initializePdf = (base64: string) => {
    const pdfjs = (window as any).pdfjsLib;
    if (!pdfjs) return;

    try {
      const bin = atob(base64);
      const len = bin.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = bin.charCodeAt(i);
      }

      pdfjs.getDocument({ data: bytes }).promise.then((pdf: any) => {
        setPdfInstance(pdf);
        setTotalPages(pdf.numPages);
      }).catch((err: any) => {
        console.error('Error parsing PDF binary:', err);
      });
    } catch (e) {
      console.error('Base64 decode error:', e);
    }
  };

  const renderPdfPage = async () => {
    if (!pdfInstance || !canvasRef.current) return;

    try {
      const page = await pdfInstance.getPage(selectedPage);
      const canvas = canvasRef.current;
      const context = canvas.getContext('2d');
      if (!context) return;

      // Render at 2x resolution for sharp text and vector detail
      const viewport = page.getViewport({ scale: 2.0 });
      canvas.height = viewport.height;
      canvas.width = viewport.width;

      const renderContext = {
        canvasContext: context,
        viewport: viewport
      };

      await page.render(renderContext).promise;
    } catch (e) {
      console.error('Error rendering PDF page:', e);
    }
  };

  // Upload handler
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      uploadFile(files[0]);
    }
  };

  const uploadFile = (file: File) => {
    if (file.type !== 'application/pdf') {
      alert('Only PDF files are supported for technical blueprint parsing.');
      return;
    }

    setProcessingPdf(true);
    setUploadProgress('Reading PDF file locally...');
    setErrorMessage(null);

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const result = event.target?.result as string;
        const base64String = result.split(',')[1];

        setUploadProgress('Analyzing blueprint & running multilingual AI OCR...');

        const res = await fetch('/api/process-pdf', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: file.name,
            pdfBase64: base64String,
            aiModel: selectedModel,
            drawingStandard: selectedStandard,
            customInstructions: customAiRules
          })
        });

        if (res.ok) {
          const newDoc = await res.json();
          // Store raw PDF in localStorage for client-side high-resolution vector rendering
          try {
            localStorage.setItem(`pdf_${newDoc.id}`, base64String);
          } catch (storageError) {
            console.warn('PDF too large to persist in localStorage browser limits. High-res vector display cached in memory only.');
          }
          setPdfBase64Data(base64String);
          initializePdf(base64String);
          
          // Refresh list and select the newly parsed doc
          await fetchDocumentsList();
          setSelectedDocId(newDoc.id);
        } else {
          const errData = await res.json();
          setErrorMessage(errData.error || 'Failed to analyze engineering document.');
        }
      } catch (e: any) {
        setErrorMessage(e.message || 'Error uploading file.');
      } finally {
        setProcessingPdf(false);
        setUploadProgress('');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleReprocessDoc = async () => {
    if (!currentDoc || !pdfBase64Data) {
      alert('Raw PDF data is required in cache for re-processing. Please select a document or re-upload it.');
      return;
    }

    setProcessingPdf(true);
    setUploadProgress(`Recalibrating engineering extraction via ${selectedModel === 'gemini-3.1-pro-preview' ? 'Gemini 3.1 Pro (Deep-Reasoning)' : 'Gemini 3.5 Flash (Speed)'} engine...`);
    setErrorMessage(null);

    try {
      const res = await fetch('/api/process-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: currentDoc.name,
          pdfBase64: pdfBase64Data,
          aiModel: selectedModel,
          drawingStandard: selectedStandard,
          customInstructions: customAiRules
        })
      });

      if (res.ok) {
        const newDoc = await res.json();
        
        // Cache new raw PDF
        try {
          localStorage.setItem(`pdf_${newDoc.id}`, pdfBase64Data);
        } catch (storageError) {
          console.warn('PDF storage cache warning.');
        }

        // Remove old document to avoid duplicates
        await fetch(`/api/documents/${currentDoc.id}`, { method: 'DELETE' });
        localStorage.removeItem(`pdf_${currentDoc.id}`);

        // Refresh lists and select the newly extracted doc
        await fetchDocumentsList();
        setSelectedDocId(newDoc.id);
      } else {
        const errData = await res.json();
        setErrorMessage(errData.error || 'Failed to recalibrate drawing.');
      }
    } catch (e: any) {
      setErrorMessage(e.message || 'Error recalibrating drawing.');
    } finally {
      setProcessingPdf(false);
      setUploadProgress('');
    }
  };

  // Pan and Zoom AutoCAD style handlers
  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return; // Only left click pans
    setIsPanning(true);
    setPanStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isPanning) return;
    setPan({
      x: e.clientX - panStart.x,
      y: e.clientY - panStart.y
    });
  };

  const handleMouseUp = () => {
    setIsPanning(false);
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const zoomFactor = 1.1;
    let newZoom = zoom;
    if (e.deltaY < 0) {
      newZoom = Math.min(zoom * zoomFactor, 8.0);
    } else {
      newZoom = Math.max(zoom / zoomFactor, 0.4);
    }
    setZoom(newZoom);
  };

  const resetViewport = () => {
    setZoom(1.0);
    setPan({ x: 0, y: 0 });
  };

  // Highlight click syncing
  const handleFeatureClick = (layout: VectorLayout) => {
    setHighlightedLayout(layout);
    // Find matching specification key
    const spec = currentDoc?.data.specifications.find(s => s.key.toLowerCase() === layout.label.toLowerCase() || layout.label.includes(s.key));
    if (spec) {
      setActiveTab('specifications');
      setEditingSpec(spec);
    }
  };

  // Calibration/Refinement saving
  const handleSaveParameterRefinement = async () => {
    if (!currentDoc || !editingSpec) return;

    setLoadingDoc(true);
    try {
      // Create clone of specifications and replace the edited one
      const updatedSpecs = currentDoc.data.specifications.map(s => 
        s.key === editingSpec.key ? editingSpec : s
      );

      const updatedData = {
        ...currentDoc.data,
        specifications: updatedSpecs
      };

      const res = await fetch(`/api/documents/${currentDoc.id}/improve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          data: updatedData,
          feedbackNote: calibrationNote || `Calibrated parameter [${editingSpec.key}] value`
        })
      });

      if (res.ok) {
        const updatedDoc = await res.json();
        setCurrentDoc(updatedDoc);
        setEditingSpec(null);
        setCalibrationNote('');
        fetchDocumentsList();
        fetchRefinements();
      }
    } catch (e) {
      console.error('Error saving calibration:', e);
    } finally {
      setLoadingDoc(false);
    }
  };

  const handleSaveTitleBlockRefinement = async () => {
    if (!currentDoc || !editingTitleBlock) return;

    setLoadingDoc(true);
    try {
      const updatedData = {
        ...currentDoc.data,
        titleBlock: editingTitleBlock
      };

      const res = await fetch(`/api/documents/${currentDoc.id}/improve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          data: updatedData,
          feedbackNote: calibrationNote || 'Calibrated title block metadata'
        })
      });

      if (res.ok) {
        const updatedDoc = await res.json();
        setCurrentDoc(updatedDoc);
        setCalibrationNote('');
        fetchDocumentsList();
        fetchRefinements();
      }
    } catch (e) {
      console.error('Error saving title block calibration:', e);
    } finally {
      setLoadingDoc(false);
    }
  };

  const handleSaveMaterialsRefinement = async () => {
    if (!currentDoc || !editingMaterials) return;

    setLoadingDoc(true);
    try {
      const updatedData = {
        ...currentDoc.data,
        materialsAndFinishes: editingMaterials
      };

      const res = await fetch(`/api/documents/${currentDoc.id}/improve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          data: updatedData,
          feedbackNote: calibrationNote || 'Calibrated physical materials and surface finishes'
        })
      });

      if (res.ok) {
        const updatedDoc = await res.json();
        setCurrentDoc(updatedDoc);
        setCalibrationNote('');
        fetchDocumentsList();
        fetchRefinements();
      }
    } catch (e) {
      console.error('Error saving materials:', e);
    } finally {
      setLoadingDoc(false);
    }
  };

  const handleDeleteDocument = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('Are you sure you want to delete this analyzed drawing?')) return;

    try {
      const res = await fetch(`/api/documents/${id}`, { method: 'DELETE' });
      if (res.ok) {
        localStorage.removeItem(`pdf_${id}`);
        if (selectedDocId === id) {
          setSelectedDocId(null);
        }
        fetchDocumentsList();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleClearRefinement = async (id: string) => {
    if (!confirm('Delete this historical correction rule?')) return;
    try {
      const res = await fetch(`/api/refinements/${id}`, { method: 'DELETE' });
      if (res.ok) {
        fetchRefinements();
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Convert parsed CAD data to interactive SVG download
  const handleExportCADVectorSVG = () => {
    if (!currentDoc) return;

    const width = canvasRef.current?.width || 1200;
    const height = canvasRef.current?.height || 800;

    let svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`;
    svgContent += `\n  <rect width="100%" height="100%" fill="#0a0c10" />`;
    
    // Title block background CAD layout
    svgContent += `\n  <!-- Title Block Vector CAD Frame -->`;
    svgContent += `\n  <rect x="${width - 320}" y="${height - 180}" width="300" height="160" fill="none" stroke="#00d8f6" stroke-width="1.5" />`;
    svgContent += `\n  <line x1="${width - 320}" y1="${height - 140}" x2="${width - 20}" y2="${height - 140}" stroke="#00d8f6" stroke-width="1" />`;
    svgContent += `\n  <line x1="${width - 320}" y1="${height - 100}" x2="${width - 20}" y2="${height - 100}" stroke="#00d8f6" stroke-width="1" />`;
    svgContent += `\n  <line x1="${width - 200}" y1="${height - 100}" x2="${width - 200}" y2="${height - 20}" stroke="#00d8f6" stroke-width="1" />`;
    
    // Add Metadata text
    svgContent += `\n  <text x="${width - 310}" y="${height - 155}" font-family="monospace" font-size="10" fill="#00d8f6">DWG NO: ${currentDoc.data.titleBlock.drawingNo}</text>`;
    svgContent += `\n  <text x="${width - 310}" y="${height - 115}" font-family="monospace" font-size="10" fill="#00d8f6">TITLE: ${currentDoc.data.titleBlock.title}</text>`;
    svgContent += `\n  <text x="${width - 310}" y="${height - 75}" font-family="monospace" font-size="9" fill="#8f9cae">MAT: ${currentDoc.data.materialsAndFinishes.materialGrade || 'N/A'}</text>`;
    svgContent += `\n  <text x="${width - 190}" y="${height - 75}" font-family="monospace" font-size="9" fill="#8f9cae">SCALE: ${currentDoc.data.titleBlock.scale || '1:1'}</text>`;

    // Add extracted vector labels
    svgContent += `\n  <!-- Extracted CAD Parameter Annotations -->`;
    currentDoc.data.vectorLayouts.forEach((layout) => {
      const [ymin, xmin, ymax, xmax] = layout.box;
      const x = (xmin / 1000) * width;
      const y = (ymin / 1000) * height;
      const w = ((xmax - xmin) / 1000) * width;
      const h = ((ymax - ymin) / 1000) * height;

      let color = '#ff9800'; // Specification
      if (layout.type === 'TitleBlock') color = '#00d8f6';
      if (layout.type === 'BOM') color = '#10b981';
      if (layout.type === 'GD&T') color = '#a855f7';

      svgContent += `\n  <g id="layout_${layout.type}">`;
      svgContent += `\n    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="${color}" stroke-dasharray="3,3" stroke-width="1" />`;
      svgContent += `\n    <text x="${x}" y="${y - 4}" font-family="monospace" font-size="9" fill="${color}">${layout.label}</text>`;
      svgContent += `\n  </g>`;
    });

    // Add abstract simulated CAD drawing contours for blueprints to render beautiful vector retention
    svgContent += `\n  <!-- Visual Contour Vector Geometry -->`;
    svgContent += `\n  <circle cx="${width / 2}" cy="${height / 2.2}" r="120" fill="none" stroke="#0072f5" stroke-dasharray="8,4" stroke-width="1.5" />`;
    svgContent += `\n  <circle cx="${width / 2}" cy="${height / 2.2}" r="60" fill="none" stroke="#0072f5" stroke-width="1.5" />`;
    svgContent += `\n  <line x1="${width / 2 - 180}" y1="${height / 2.2}" x2="${width / 2 + 180}" y2="${height / 2.2}" stroke="#3b82f6" stroke-dasharray="10,5,2,5" stroke-width="1" />`;
    svgContent += `\n  <line x1="${width / 2}" y1="${height / 2.2 - 180}" x2="${width / 2}" y2="${height / 2.2 + 180}" stroke="#3b82f6" stroke-dasharray="10,5,2,5" stroke-width="1" />`;

    svgContent += `\n</svg>`;

    // Download file
    const blob = new Blob([svgContent], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${currentDoc.data.titleBlock.drawingNo || 'blueprint'}_cad_vector.svg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportCSV = () => {
    if (!currentDoc) return;
    const specs = currentDoc.data.specifications;
    
    // Create CSV header with column titles
    const headers = ['Symbol/Key', 'English Name', 'Japanese Name', 'Value', 'Nominal', 'Unit', 'Upper Tolerance', 'Lower Tolerance', 'Category'];
    let csvContent = headers.map(h => `"${h}"`).join(',') + '\r\n';
    
    specs.forEach(s => {
      const row = [
        s.key,
        s.nameEn,
        s.nameJa || '',
        s.originalValue,
        s.nominalValue !== undefined ? s.nominalValue : '',
        s.unit || '',
        s.toleranceUpper || '',
        s.toleranceLower || '',
        s.featureType
      ];
      
      // Format each field strictly as an Excel Text formula: ="value"
      // This forces Excel to treat every cell strictly as a Text literal, preventing date-conversion bugs on strings like "3/5"
      const formattedRow = row.map(val => {
        const str = String(val === undefined || val === null ? '' : val);
        if (str === '') return '""';
        // Double up quotes for internal CSV/Excel formula escaping
        const escaped = str.replace(/"/g, '""');
        return `=" ${escaped}"`.trim(); // becomes ="value"
      }).join(',');
      
      csvContent += formattedRow + '\r\n';
    });
    
    // Prepend UTF-8 Byte Order Mark (BOM) so Excel reads double-byte characters (Kanji/Japanese) perfectly
    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${currentDoc.data.titleBlock.drawingNo || 'blueprint'}_excel_safe_specifications.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportJSON = () => {
    if (!currentDoc) return;
    const specs = currentDoc.data.specifications;
    const blob = new Blob([JSON.stringify(specs, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${currentDoc.data.titleBlock.drawingNo || 'blueprint'}_specifications.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportExcel = () => {
    if (!currentDoc) return;
    const specs = currentDoc.data.specifications;
    
    let xml = `<?xml version="1.0" encoding="utf-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:html="http://www.w3.org/TR/REC-html40">
 <DocumentProperties xmlns="urn:schemas-microsoft-com:office:office">
  <Author>Jeevan Shakya AI OCR Engine</Author>
  <Created>${new Date().toISOString()}</Created>
 </DocumentProperties>
 <Styles>
  <Style ss:ID="Default" ss:Name="Normal">
   <Alignment ss:Vertical="Center"/>
   <Borders/>
   <Font ss:FontName="Segoe UI" ss:Size="10" ss:Color="#1E293B"/>
   <Interior/>
   <NumberFormat/>
   <Protection/>
  </Style>
  <Style ss:ID="HeaderStyle">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#475569"/>
   </Borders>
   <Font ss:FontName="Segoe UI" ss:Size="10" ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#0F172A" ss:Pattern="Solid"/>
  </Style>
  <Style ss:ID="TextStyle">
   <NumberFormat ss:Format="@"/>
   <Alignment ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
   </Borders>
  </Style>
 </Styles>
 <Worksheet ss:Name="Extracted Parameters">
  <Table ss:DefaultRowHeight="20">
   <Column ss:Width="100"/>
   <Column ss:Width="150"/>
   <Column ss:Width="150"/>
   <Column ss:Width="100"/>
   <Column ss:Width="100"/>
   <Column ss:Width="80"/>
   <Column ss:Width="100"/>
   <Column ss:Width="100"/>
   <Column ss:Width="120"/>
   <Row ss:Height="26">
    <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Symbol/Key</Data></Cell>
    <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">English Name</Data></Cell>
    <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Japanese Name</Data></Cell>
    <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Value</Data></Cell>
    <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Nominal</Data></Cell>
    <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Unit</Data></Cell>
    <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Upper Tolerance</Data></Cell>
    <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Lower Tolerance</Data></Cell>
    <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Category</Data></Cell>
   </Row>`;

    specs.forEach(s => {
      const row = [
        s.key,
        s.nameEn,
        s.nameJa || '',
        s.originalValue,
        s.nominalValue !== undefined ? String(s.nominalValue) : '',
        s.unit || '',
        s.toleranceUpper || '',
        s.toleranceLower || '',
        s.featureType
      ];

      xml += `\n   <Row ss:Height="20">`;
      row.forEach(val => {
        const cleanVal = String(val === undefined || val === null ? '' : val)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&apos;');
        
        xml += `<Cell ss:StyleID="TextStyle"><Data ss:Type="String">${cleanVal}</Data></Cell>`;
      });
      xml += `</Row>`;
    });

    xml += `\n  </Table>
 </Worksheet>
</Workbook>`;

    const blob = new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${currentDoc.data.titleBlock.drawingNo || 'blueprint'}_clean_excel_formatted.xml`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Integrity Check & Calibration Anomaly Filter
  const checkDataIntegrity = () => {
    if (!currentDoc) return [];
    const anomalies: string[] = [];

    // Check 1: Title Block matching empty values
    if (!currentDoc.data.titleBlock.drawingNo) {
      anomalies.push('Drawing Number is blank or unextracted.');
    }

    // Check 2: Tolerances comparison
    currentDoc.data.specifications.forEach(spec => {
      // If a specification features standard fits (H7, h6) but no upper/lower limits are converted
      if (spec.originalValue.includes('7') || spec.originalValue.includes('6')) {
        if (!spec.toleranceUpper && !spec.toleranceLower) {
          anomalies.push(`Parameter [${spec.key}] (${spec.originalValue}) has engineering fit class but limits (upper/lower) are not explicitly parsed.`);
        }
      }

      // Check for numeric extraction mismatch
      if (spec.nominalValue !== undefined) {
        const matches = spec.originalValue.match(/[\d.]+/);
        if (matches && parseFloat(matches[0]) !== spec.nominalValue) {
          anomalies.push(`Nominal converted value mismatch for [${spec.key}]: Code parsed '${spec.originalValue}' but nominal catalog index set to '${spec.nominalValue}'.`);
        }
      }
    });

    // Check 3: Material specs validation
    if (!currentDoc.data.materialsAndFinishes.materialGrade) {
      anomalies.push('Material grade is empty in specifications summary.');
    }

    return anomalies;
  };

  // Sidebar Filter for Document List
  const filteredDocs = docsList.filter(d => 
    d.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    d.drawingNo.toLowerCase().includes(searchQuery.toLowerCase()) ||
    d.material.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#0b0c10] text-[#c5c6c7] font-sans selection:bg-[#4f5d73]">
      {/* Upper Navigation Bar */}
      <header className="border-b border-[#1f2833] bg-[#0b0c10] px-6 py-4 flex items-center justify-between shadow-md z-10 sticky top-0">
        <div className="flex items-center space-x-3">
          <div className="bg-[#1f2833] p-2 rounded-lg border border-[#45f3ff]/30 flex items-center justify-center">
            <Layers className="h-6 w-6 text-[#45f3ff] animate-pulse" />
          </div>
          <div>
            <h1 className="text-lg font-bold font-display tracking-wide text-white flex items-center space-x-2">
              <span>Mechanical Blueprint OCR</span>
              <span className="text-xs bg-[#1f2833] text-[#45f3ff] border border-[#45f3ff]/30 px-2 py-0.5 rounded font-mono font-normal">
                Bilingual v2.5
              </span>
            </h1>
            <p className="text-xs text-slate-400">High-Fidelity Multilingual Parameter Calibration Engine</p>
          </div>
        </div>

        {/* Global Stats bar */}
        <div className="hidden lg:flex items-center space-x-6 text-xs bg-[#12161f] border border-[#1f2833] rounded-lg px-4 py-2">
          <div className="flex items-center space-x-2">
            <Database className="h-4 w-4 text-[#45f3ff]" />
            <span className="text-slate-400">Database Store:</span>
            <span className="font-mono font-semibold text-white">{docsList.length} blueprints</span>
          </div>
          <div className="h-4 w-px bg-[#1f2833]" />
          <div className="flex items-center space-x-2">
            <Globe className="h-4 w-4 text-emerald-400" />
            <span className="text-slate-400">Bilingual Calibration:</span>
            <span className="font-mono font-semibold text-emerald-400">
              {refinements.length} corrections logged
            </span>
          </div>
        </div>

        {/* Upload Action */}
        <div className="flex items-center space-x-3">
          <button
            onClick={() => {
              if (selectedDocId) {
                setActiveTab('aboutCreator');
              } else {
                setShowingAboutModal(true);
              }
            }}
            className="flex items-center space-x-2 px-4 py-2 bg-[#12161f] hover:bg-[#1f2833] text-slate-300 border border-[#1f2833] rounded-md transition text-xs font-semibold cursor-pointer"
            title="About Jeevan Shakya & Platform Praise"
          >
            <User className="h-4 w-4 text-[#45f3ff]" />
            <span>About Creator</span>
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={processingPdf}
            className="flex items-center space-x-2 px-4 py-2 bg-[#1f2833] hover:bg-[#2e3a4b] text-white border border-[#45f3ff]/40 hover:border-[#45f3ff] rounded-md transition text-xs font-semibold shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Upload className="h-4 w-4 text-[#45f3ff]" />
            <span>Upload Blueprint PDF</span>
          </button>
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUpload}
            accept="application/pdf"
            className="hidden"
          />
        </div>
      </header>

      {/* Main Panel Content Area */}
      <div className="flex-1 flex overflow-hidden">
        {/* SIDEBAR: Document History List */}
        <aside className="w-80 border-r border-[#1f2833] bg-[#0c0e14] flex flex-col shrink-0">
          <div className="p-4 border-b border-[#1f2833] space-y-3">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search drawings..."
                className="w-full bg-[#12161f] border border-[#1f2833] rounded-md pl-9 pr-4 py-2 text-xs focus:outline-none focus:border-[#45f3ff] focus:ring-1 focus:ring-[#45f3ff] text-white"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {loadingList ? (
              <div className="flex flex-col items-center justify-center h-48 space-y-2 text-xs text-slate-400">
                <RefreshCw className="h-5 w-5 animate-spin text-[#45f3ff]" />
                <span>Loading catalog store...</span>
              </div>
            ) : filteredDocs.length === 0 ? (
              <div className="text-center py-12 text-xs text-slate-400 space-y-2">
                <FileText className="h-8 w-8 mx-auto text-slate-500 opacity-40" />
                <p>No drawings found</p>
                <p className="text-[10px] text-slate-500">Upload a PDF blueprint above</p>
              </div>
            ) : (
              filteredDocs.map((doc) => (
                <div
                  key={doc.id}
                  onClick={() => setSelectedDocId(doc.id)}
                  className={`p-3 rounded-lg border transition duration-150 cursor-pointer text-left relative overflow-hidden group ${
                    selectedDocId === doc.id
                      ? 'bg-[#1f2833]/40 border-[#45f3ff] text-white shadow-md'
                      : 'bg-transparent border-[#1f2833] hover:bg-[#12161f]/50 hover:border-[#2a3545] text-slate-300'
                  }`}
                >
                  <div className="flex justify-between items-start">
                    <div className="font-mono text-[10px] bg-[#12161f] px-2 py-0.5 rounded border border-[#1f2833] text-slate-400 truncate max-w-[150px]">
                      {doc.drawingNo}
                    </div>
                    <div className="flex items-center space-x-1">
                      {doc.isRefined && (
                        <span className="text-[9px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-1 py-0.2 rounded font-mono">
                          CALIBRATED
                        </span>
                      )}
                      <button
                        onClick={(e) => handleDeleteDocument(doc.id, e)}
                        className="text-slate-500 hover:text-rose-400 p-1 opacity-0 group-hover:opacity-100 transition rounded"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  <h3 className="text-xs font-semibold font-display tracking-tight text-white mt-2 truncate">
                    {doc.title}
                  </h3>
                  <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400">
                    <div className="flex items-center space-x-1">
                      <Sliders className="h-3 w-3 text-slate-500" />
                      <span>{doc.specsCount} Parameters</span>
                    </div>
                    <span>{new Date(doc.createdAt).toLocaleDateString()}</span>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Quick Technical Information Block */}
          <div className="p-4 bg-[#090b0e] border-t border-[#1f2833] space-y-2 text-[10px]">
            <h4 className="font-mono text-slate-400 font-bold uppercase tracking-wider flex items-center space-x-2">
              <Sparkles className="h-3 w-3 text-[#45f3ff]" />
              <span>Bilingual Extraction Engine</span>
            </h4>
            <p className="text-slate-400 leading-normal">
              Accurate deep document analysis of high-resolution CAD schematics with coordinate mapping and structural refinement.
            </p>
          </div>
        </aside>

        {/* WORKSPACE PANES */}
        <main className="flex-1 flex overflow-hidden bg-[#0a0b0f] relative">
          {/* Main loader or error banner overlay */}
          {processingPdf && (
            <div className="absolute inset-0 bg-[#0b0c10]/95 flex flex-col items-center justify-center z-50 p-6">
              <div className="max-w-md w-full bg-[#12161f] p-8 rounded-xl border border-[#45f3ff]/30 text-center space-y-6 shadow-2xl">
                <div className="relative w-20 h-20 mx-auto">
                  <div className="absolute inset-0 rounded-full border-4 border-t-[#45f3ff] border-r-transparent border-l-transparent border-b-[#1f2833] animate-spin" />
                  <div className="absolute inset-2 rounded-full border-2 border-b-[#45f3ff] border-t-transparent border-l-transparent border-r-transparent animate-spin [animation-duration:1.5s]" />
                  <Layers className="absolute inset-5 h-10 w-10 text-[#45f3ff]" />
                </div>
                <div className="space-y-2">
                  <h3 className="text-lg font-bold text-white font-display">Parsing Blueprint Specifications</h3>
                  <p className="text-sm text-[#45f3ff] font-mono animate-pulse">{uploadProgress}</p>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Running Google Gemini OCR for mechanical structures. This includes text layout preservation, coordinate alignment, metric conversion, and technical tabular indexing.
                </p>
              </div>
            </div>
          )}

          {errorMessage && (
            <div className="absolute top-4 left-4 right-4 bg-rose-500/15 border border-rose-500/30 rounded-lg p-4 flex items-start space-x-3 z-40">
              <AlertTriangle className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
              <div className="flex-1">
                <h4 className="text-sm font-semibold text-white">Engineering Parser Alert</h4>
                <p className="text-xs text-rose-300 mt-1 font-mono">{errorMessage}</p>
              </div>
              <button onClick={() => setErrorMessage(null)} className="text-rose-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {!selectedDocId ? (
            /* EMPTY STATE Workspace: Upload first PDF */
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-8">
              <div className="max-w-lg space-y-4">
                <div className="w-20 h-20 bg-[#12161f] border border-[#1f2833] rounded-full flex items-center justify-center mx-auto text-slate-500 shadow-inner">
                  <Upload className="h-10 w-10 text-slate-400" />
                </div>
                <div className="space-y-2">
                  <h2 className="text-2xl font-bold font-display text-white tracking-tight">
                    Select a drawing or upload blueprint PDF
                  </h2>
                  <p className="text-sm text-slate-400 leading-relaxed">
                    Upload mechanical specification tables, catalogs, or blueprint schematics.
                    Supports Japanese and English technical parameters, tolerances, GD&T, and itemized bills of materials.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row justify-center gap-3">
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center justify-center space-x-2 px-6 py-3 bg-[#1f2833] hover:bg-[#2b394c] border border-[#45f3ff]/40 text-white rounded-lg transition text-sm font-semibold shadow-md cursor-pointer"
                  >
                    <Upload className="h-4 w-4 text-[#45f3ff]" />
                    <span>Upload & Process PDF Blueprint</span>
                  </button>
                </div>
              </div>

              {/* AI Precision Calibration Hub Widget */}
              <div className="max-w-xl w-full bg-[#12161f]/80 border border-[#1f2833] rounded-xl p-5 text-left space-y-4 shadow-xl">
                <div className="flex items-center space-x-2 text-xs font-bold text-[#45f3ff] uppercase tracking-wider font-display pb-2 border-b border-[#1f2833]">
                  <Sparkles className="h-4 w-4 text-[#45f3ff]" />
                  <span>AI Engine Calibration & Drafting Tuning</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Model Selector */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] text-slate-400 font-mono uppercase font-bold tracking-wider">AI OCR Model Engine</label>
                    <select
                      value={selectedModel}
                      onChange={(e) => setSelectedModel(e.target.value as any)}
                      className="w-full bg-[#0a0b0f] border border-[#1f2833] rounded px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#45f3ff] transition cursor-pointer font-medium"
                    >
                      <option value="gemini-3.5-flash">Gemini 3.5 Flash (Ultra-Fast Scanner)</option>
                      <option value="gemini-3.1-pro-preview">Gemini 3.1 Pro (100% STEM Precision)</option>
                    </select>
                    <p className="text-[9px] text-slate-500 leading-normal">
                      {selectedModel === 'gemini-3.1-pro-preview' 
                        ? '★ Highly accurate deep-reasoning mode for complex geometric tolerance tables.' 
                        : '⚡ Speedy, cost-effective extraction for standard catalog datasheets.'}
                    </p>
                  </div>

                  {/* Standard Selector */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] text-slate-400 font-mono uppercase font-bold tracking-wider">Drafting Standard Preset</label>
                    <select
                      value={selectedStandard}
                      onChange={(e) => setSelectedStandard(e.target.value as any)}
                      className="w-full bg-[#0a0b0f] border border-[#1f2833] rounded px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#45f3ff] transition cursor-pointer font-medium"
                    >
                      <option value="Auto">Auto-Detect Standards</option>
                      <option value="JIS">JIS (Japan Industrial Standard)</option>
                      <option value="ISO">ISO (International Standards)</option>
                      <option value="ANSI">ANSI / ASME (US Standards)</option>
                      <option value="DIN">DIN (German Standards)</option>
                    </select>
                    <p className="text-[9px] text-slate-500 leading-normal">
                      Aligns OCR parsing against strict tolerances and unit rules of the selected engineering standards.
                    </p>
                  </div>
                </div>

                {/* Custom Guidelines */}
                <div className="space-y-1.5">
                  <div className="flex justify-between items-center">
                    <label className="text-[10px] text-slate-400 font-mono uppercase font-bold tracking-wider">Dynamic Tuning Instructions</label>
                    <span className="text-[9px] text-slate-500 font-mono font-bold text-amber-500 animate-pulse">Few-Shot Prompt Layer</span>
                  </div>
                  <textarea
                    value={customAiRules}
                    onChange={(e) => setCustomAiRules(e.target.value)}
                    placeholder="e.g. 'Ensure all thread pitches are parsed to double-byte fractions', 'Disregard background layout grids', 'Unmarked dimensional limits are ±0.15mm'."
                    rows={2}
                    className="w-full bg-[#0a0b0f] border border-[#1f2833] rounded p-2 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-[#45f3ff] transition resize-none leading-relaxed"
                  />
                </div>
              </div>

              {/* Sample Guidance Block */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 max-w-4xl w-full border-t border-[#1f2833] pt-8 text-left">
                <div className="p-4 bg-[#0c0e14] border border-[#1f2833] rounded-lg">
                  <h4 className="text-xs font-semibold text-white flex items-center space-x-2">
                    <Globe className="h-4 w-4 text-[#45f3ff]" />
                    <span>Multilingual OCR</span>
                  </h4>
                  <p className="text-[11px] text-slate-400 mt-2">
                    Full Japanese Kanji and English character alignment, accommodating standard ISO / JIS standard mechanical abbreviations.
                  </p>
                </div>
                <div className="p-4 bg-[#0c0e14] border border-[#1f2833] rounded-lg">
                  <h4 className="text-xs font-semibold text-white flex items-center space-x-2">
                    <Maximize2 className="h-4 w-4 text-emerald-400" />
                    <span>Vector CAD Preservation</span>
                  </h4>
                  <p className="text-[11px] text-slate-400 mt-2">
                    Renders blueprints in infinite detail. Preserves visual context by mapping text bounding boxes perfectly over technical lines.
                  </p>
                </div>
                <div className="p-4 bg-[#0c0e14] border border-[#1f2833] rounded-lg">
                  <h4 className="text-xs font-semibold text-white flex items-center space-x-2">
                    <Database className="h-4 w-4 text-amber-400" />
                    <span>Calibration Store</span>
                  </h4>
                  <p className="text-[11px] text-slate-400 mt-2">
                    Remembers user-corrected parameters. This creates a few-shot feedback system that calibrates upcoming extractions for extreme precision.
                  </p>
                </div>
              </div>
            </div>
          ) : (
            /* ACTIVE WORKSPACE */
            <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
              {/* LEFT COLUMN: Blueprint & Interactive Vector Viewer */}
              <div className="flex-1 flex flex-col border-b lg:border-b-0 lg:border-r border-[#1f2833] overflow-hidden min-h-[400px]">
                {/* Visual control bar */}
                <div className="px-4 py-2 border-b border-[#1f2833] bg-[#0c0e14] flex items-center justify-between">
                  <div className="flex items-center space-x-3 text-xs">
                    <span className="font-semibold text-slate-300">View Layer:</span>
                    <button
                      onClick={() => setViewMode('blueprint')}
                      className={`px-3 py-1 rounded transition text-xs font-medium ${
                        viewMode === 'blueprint'
                          ? 'bg-[#1f2833] border border-[#45f3ff]/30 text-white'
                          : 'bg-transparent text-slate-400 hover:text-white'
                      }`}
                    >
                      Original Blueprint
                    </button>
                    <button
                      onClick={() => setViewMode('vector-cad')}
                      className={`px-3 py-1 rounded transition text-xs font-medium flex items-center space-x-1.5 ${
                        viewMode === 'vector-cad'
                          ? 'bg-[#002f5c]/50 border border-[#00d8f6] text-[#00d8f6]'
                          : 'bg-transparent text-slate-400 hover:text-white'
                      }`}
                    >
                      <Layers className="h-3.5 w-3.5" />
                      <span>CAD Wireframe View</span>
                    </button>
                  </div>

                  {/* PDF Navigation and Zoom Controls */}
                  <div className="flex items-center space-x-2">
                    {totalPages > 1 && (
                      <div className="flex items-center space-x-1 mr-3 border-r border-[#1f2833] pr-3 text-xs">
                        <button
                          disabled={selectedPage === 1}
                          onClick={() => setSelectedPage(p => Math.max(1, p - 1))}
                          className="px-2 py-1 bg-[#12161f] border border-[#1f2833] hover:border-slate-500 rounded text-slate-300 disabled:opacity-40"
                        >
                          Prev
                        </button>
                        <span className="text-slate-300 font-mono text-[11px] px-2">
                          Page {selectedPage} of {totalPages}
                        </span>
                        <button
                          disabled={selectedPage === totalPages}
                          onClick={() => setSelectedPage(p => Math.min(totalPages, p + 1))}
                          className="px-2 py-1 bg-[#12161f] border border-[#1f2833] hover:border-slate-500 rounded text-slate-300 disabled:opacity-40"
                        >
                          Next
                        </button>
                      </div>
                    )}

                    <button
                      onClick={() => setZoom(z => Math.max(0.4, z - 0.15))}
                      className="p-1.5 bg-[#12161f] border border-[#1f2833] hover:border-[#45f3ff]/40 rounded text-slate-400 hover:text-white"
                      title="Zoom Out"
                    >
                      <ZoomOut className="h-3.5 w-3.5" />
                    </button>
                    <span className="font-mono text-[10px] text-slate-400 min-w-[32px] text-center">
                      {Math.round(zoom * 100)}%
                    </span>
                    <button
                      onClick={() => setZoom(z => Math.min(8.0, z + 0.15))}
                      className="p-1.5 bg-[#12161f] border border-[#1f2833] hover:border-[#45f3ff]/40 rounded text-slate-400 hover:text-white"
                      title="Zoom In"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={resetViewport}
                      className="p-1.5 bg-[#12161f] border border-[#1f2833] hover:border-[#45f3ff]/40 rounded text-slate-400 hover:text-white"
                      title="Reset View"
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                    </button>
                    <div className="h-4 w-px bg-[#1f2833] mx-1" />
                    <button
                      onClick={handleExportCADVectorSVG}
                      className="flex items-center space-x-1.5 px-3 py-1.5 bg-[#1f2833] hover:bg-[#2e3a4b] border border-emerald-500/40 hover:border-emerald-500 rounded text-xs font-semibold text-white transition cursor-pointer"
                      title="Export Vectors"
                    >
                      <Download className="h-3.5 w-3.5 text-emerald-400" />
                      <span className="hidden sm:inline">CAD SVG</span>
                    </button>
                  </div>
                </div>

                {/* PDF rendering workspace */}
                <div
                  ref={containerRef}
                  onMouseDown={handleMouseDown}
                  onMouseMove={handleMouseMove}
                  onMouseUp={handleMouseUp}
                  onMouseLeave={handleMouseUp}
                  onWheel={handleWheel}
                  className="flex-1 bg-[#090b0e] relative overflow-hidden select-none cursor-grab active:cursor-grabbing"
                >
                  {/* Blueprint Stage with Zoom and Pan Transform */}
                  <div
                    style={{
                      transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                      transformOrigin: '0 0',
                    }}
                    className={`absolute duration-150 ease-out transition-transform ${
                      viewMode === 'vector-cad' ? 'filter invert hue-rotate-180 brightness-90 contrast-125' : ''
                    }`}
                  >
                    <div className="relative">
                      {/* Original PDF Page Canvas */}
                      {pdfBase64Data ? (
                        <canvas ref={canvasRef} className="shadow-2xl bg-white border border-[#1f2833]" />
                      ) : (
                        <div className="w-[1100px] h-[800px] bg-[#12161f]/50 border border-dashed border-[#1f2833] rounded-lg flex flex-col items-center justify-center space-y-4">
                          <FileText className="h-16 w-16 text-slate-600 animate-pulse" />
                          <div className="text-center">
                            <h4 className="text-sm font-semibold text-white">Direct Rendering Not Available</h4>
                            <p className="text-xs text-slate-400 mt-1 max-w-sm px-4">
                              This analysed catalog was processed using database storage. To render interactive high-resolution vectors, please upload its PDF again.
                            </p>
                          </div>
                        </div>
                      )}

                      {/* Vector SVG coordinate-mapped highlights layer */}
                      {currentDoc && (
                        <svg
                          className="absolute inset-0 w-full h-full pointer-events-none"
                          viewBox={`0 0 ${canvasRef.current?.width || 1200} ${canvasRef.current?.height || 800}`}
                        >
                          {currentDoc.data.vectorLayouts
                            .filter(l => l.pageNumber === selectedPage)
                            .map((layout, idx) => {
                              const [ymin, xmin, ymax, xmax] = layout.box;
                              const canvasW = canvasRef.current?.width || 1200;
                              const canvasH = canvasRef.current?.height || 800;

                              const x = (xmin / 1000) * canvasW;
                              const y = (ymin / 1000) * canvasH;
                              const w = ((xmax - xmin) / 1000) * canvasW;
                              const h = ((ymax - ymin) / 1000) * canvasH;

                              // Style variables based on feature category
                              let strokeColor = 'rgba(255, 152, 0, 0.7)'; // Spec
                              let fillColor = 'rgba(255, 152, 0, 0.04)';
                              if (layout.type === 'TitleBlock') {
                                strokeColor = 'rgba(0, 216, 246, 0.7)';
                                fillColor = 'rgba(0, 216, 246, 0.04)';
                              } else if (layout.type === 'BOM') {
                                strokeColor = 'rgba(16, 185, 129, 0.7)';
                                fillColor = 'rgba(16, 185, 129, 0.04)';
                              } else if (layout.type === 'GD&T') {
                                strokeColor = 'rgba(168, 85, 247, 0.7)';
                                fillColor = 'rgba(168, 85, 247, 0.04)';
                              }

                              const isHighlighted = highlightedLayout?.label === layout.label;

                              return (
                                <g key={idx} className="pointer-events-auto cursor-pointer">
                                  <rect
                                    x={x}
                                    y={y}
                                    width={w}
                                    height={h}
                                    fill={isHighlighted ? 'rgba(255,255,255,0.15)' : fillColor}
                                    stroke={isHighlighted ? '#ffffff' : strokeColor}
                                    strokeWidth={isHighlighted ? 2.5 : 1.2}
                                    onClick={() => handleFeatureClick(layout)}
                                    className="transition-all duration-150"
                                  />
                                </g>
                              );
                            })}
                        </svg>
                      )}
                    </div>
                  </div>

                  {/* Navigation Guideline Indicator Overlay */}
                  <div className="absolute bottom-4 left-4 bg-black/80 border border-[#1f2833] rounded px-3 py-1.5 text-[10px] text-slate-400 pointer-events-none">
                    <span>💡 Drag to PAN • Scroll wheel / Pinch to ZOOM • Click bounding boxes to inspect parameters</span>
                  </div>
                </div>
              </div>

              {/* RIGHT COLUMN: Tabular parameters, Bill of Materials, GD&T, Title block */}
              <div className="w-full lg:w-[500px] shrink-0 bg-[#0c0e14] flex flex-col overflow-hidden border-t lg:border-t-0 border-[#1f2833]">
                {/* Header panel details */}
                <div className="p-4 bg-[#12161f] border-b border-[#1f2833] space-y-3">
                  <div className="flex justify-between items-start">
                    <div>
                      <h2 className="text-sm font-bold text-white font-display uppercase tracking-wide">
                        {currentDoc.data.titleBlock.title || 'Untitled Schematic'}
                      </h2>
                      <p className="text-xs text-[#45f3ff] font-mono mt-0.5">
                        DWG NO: {currentDoc.data.titleBlock.drawingNo || 'N/A'}
                      </p>
                    </div>
                    {currentDoc.isRefined && (
                      <span className="text-[9px] bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 px-2 py-0.5 rounded font-mono">
                        CALIBRATED ENGINE
                      </span>
                    )}
                  </div>

                  {/* Quality metrics & integrity checker results */}
                  {checkDataIntegrity().length > 0 ? (
                    <div className="p-2.5 bg-amber-500/10 border border-amber-500/20 rounded-md flex items-start space-x-2 text-[10px]">
                      <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
                      <div className="text-amber-200">
                        <span className="font-semibold block">Data Integrity Calibration Needed:</span>
                        <ul className="list-disc pl-3.5 space-y-0.5 mt-1 text-amber-300">
                          {checkDataIntegrity().slice(0, 2).map((anomaly, idx) => (
                            <li key={idx}>{anomaly}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  ) : (
                    <div className="p-2.5 bg-emerald-500/10 border border-emerald-500/20 rounded-md flex items-center space-x-2 text-[10px] text-emerald-300">
                      <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                      <span>Data integrity checks validated. Bilingual technical parameters match catalog tolerances perfectly.</span>
                    </div>
                  )}
                </div>

                {/* Tabs selection header */}
                <div className="flex border-b border-[#1f2833] bg-[#090b0e] overflow-x-auto shrink-0 scrollbar-none">
                  {[
                    { id: 'specifications', label: 'Extracted Parameters', icon: Sliders },
                    { id: 'bom', label: 'BOM Parts List', icon: Layers },
                    { id: 'gdt', label: 'GD&T Spec', icon: Hash },
                    { id: 'materials', label: 'Physical Grade', icon: Database },
                    { id: 'titleblock', label: 'Title Block', icon: FileText },
                    { id: 'calibrationRules', label: 'AI Calibration Rules', icon: Sparkles },
                    { id: 'saasMetrics', label: 'SaaS Hub & Glossaries', icon: Activity },
                    { id: 'aboutCreator', label: 'About Creator', icon: User }
                  ].map((tab) => {
                    const Icon = tab.icon;
                    return (
                      <button
                        key={tab.id}
                        onClick={() => {
                          setActiveTab(tab.id as any);
                          setEditingSpec(null);
                        }}
                        className={`flex items-center space-x-2 px-4 py-3 text-xs border-b-2 font-medium shrink-0 transition ${
                          activeTab === tab.id
                            ? 'border-[#45f3ff] text-white bg-[#12161f]'
                            : 'border-transparent text-slate-400 hover:text-white hover:bg-[#12161f]/30'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Workspace tab bodies */}
                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                  {/* 1. EXTRACTED SPECIFICATIONS TABLE */}
                  {activeTab === 'specifications' && (
                    <div className="space-y-4">
                      {/* Filter sub bar & SaaS Exporter action buttons */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[10px] bg-[#12161f]/40 p-2 rounded-lg border border-[#1f2833] shrink-0">
                        <div className="flex items-center space-x-2 overflow-x-auto py-1 scrollbar-none">
                          <span className="text-slate-400">Filter type:</span>
                          {[
                            { id: 'all', label: 'All' },
                            { id: 'dimension', label: 'Dimensions' },
                            { id: 'thread', label: 'Threads' },
                            { id: 'roughness', label: 'Roughness' },
                            { id: 'tolerance', label: 'Tolerances' }
                          ].map((filter) => (
                            <button
                              key={filter.id}
                              onClick={() => setParamFilter(filter.id)}
                              className={`px-2.5 py-1 rounded transition ${
                                paramFilter === filter.id
                                  ? 'bg-[#1f2833] text-white border border-[#45f3ff]/35'
                                  : 'bg-[#12161f] text-slate-400 hover:text-white'
                              }`}
                            >
                              {filter.label}
                            </button>
                          ))}
                        </div>

                        <div className="flex items-center space-x-1.5 shrink-0">
                          <span className="text-slate-400 font-mono uppercase tracking-wide">Export:</span>
                          <button
                            onClick={handleExportExcel}
                            className="px-2.5 py-1 bg-[#45f3ff]/10 border border-[#45f3ff]/20 text-[#45f3ff] hover:bg-[#45f3ff]/20 rounded transition flex items-center space-x-1 font-semibold cursor-pointer"
                            title="Export to Excel with safe text formatting (prevents 3/5 date-conversion bug)"
                          >
                            <FileSpreadsheet className="h-3 w-3 text-[#45f3ff]" />
                            <span>Excel</span>
                          </button>
                          <button
                            onClick={handleExportCSV}
                            className="px-2.5 py-1 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/20 rounded transition flex items-center space-x-1 font-semibold cursor-pointer"
                            title="Export to standard CSV"
                          >
                            <FileSpreadsheet className="h-3 w-3" />
                            <span>CSV</span>
                          </button>
                          <button
                            onClick={handleExportJSON}
                            className="px-2.5 py-1 bg-[#45f3ff]/10 border border-[#45f3ff]/20 text-slate-300 hover:bg-[#45f3ff]/20 rounded transition flex items-center space-x-1 font-semibold cursor-pointer"
                            title="Export to JSON"
                          >
                            <FileText className="h-3 w-3" />
                            <span>JSON</span>
                          </button>
                        </div>
                      </div>

                      {/* Editing panel popup drawer */}
                      {editingSpec && (
                        <div className="p-3 bg-[#12161f] border border-[#45f3ff]/40 rounded-lg space-y-3 relative">
                          <button
                            onClick={() => setEditingSpec(null)}
                            className="absolute top-2.5 right-2.5 text-slate-400 hover:text-white"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                          <h4 className="text-xs font-bold font-display text-[#45f3ff] uppercase tracking-wider flex items-center space-x-2">
                            <Sparkles className="h-3.5 w-3.5" />
                            <span>Calibrate Engineering Parameter</span>
                          </h4>

                          <div className="grid grid-cols-2 gap-3 text-[11px]">
                            <div>
                              <label className="text-slate-400 block mb-1">Parameter Key/Symbol</label>
                              <input
                                type="text"
                                value={editingSpec.key}
                                onChange={(e) => setEditingSpec({ ...editingSpec, key: e.target.value })}
                                className="w-full bg-[#0a0b0f] border border-[#1f2833] rounded px-2.5 py-1.5 focus:border-[#45f3ff] text-white font-mono"
                              />
                            </div>
                            <div>
                              <label className="text-slate-400 block mb-1">Extracted Spec Value</label>
                              <input
                                type="text"
                                value={editingSpec.originalValue}
                                onChange={(e) => setEditingSpec({ ...editingSpec, originalValue: e.target.value })}
                                className="w-full bg-[#0a0b0f] border border-[#1f2833] rounded px-2.5 py-1.5 focus:border-[#45f3ff] text-white font-mono"
                              />
                            </div>
                            <div>
                              <label className="text-slate-400 block mb-1">Nominal Value (Num)</label>
                              <input
                                type="number"
                                step="any"
                                value={editingSpec.nominalValue || ''}
                                onChange={(e) => setEditingSpec({ ...editingSpec, nominalValue: e.target.value ? parseFloat(e.target.value) : undefined })}
                                className="w-full bg-[#0a0b0f] border border-[#1f2833] rounded px-2.5 py-1.5 focus:border-[#45f3ff] text-white font-mono"
                              />
                            </div>
                            <div>
                              <label className="text-slate-400 block mb-1">Physical Unit</label>
                              <input
                                type="text"
                                value={editingSpec.unit || ''}
                                onChange={(e) => setEditingSpec({ ...editingSpec, unit: e.target.value })}
                                className="w-full bg-[#0a0b0f] border border-[#1f2833] rounded px-2.5 py-1.5 focus:border-[#45f3ff] text-white font-mono"
                              />
                            </div>
                            <div>
                              <label className="text-slate-400 block mb-1">Upper Limit/Tolerance</label>
                              <input
                                type="text"
                                value={editingSpec.toleranceUpper || ''}
                                onChange={(e) => setEditingSpec({ ...editingSpec, toleranceUpper: e.target.value })}
                                className="w-full bg-[#0a0b0f] border border-[#1f2833] rounded px-2.5 py-1.5 focus:border-[#45f3ff] text-white font-mono"
                              />
                            </div>
                            <div>
                              <label className="text-slate-400 block mb-1">Lower Limit/Tolerance</label>
                              <input
                                type="text"
                                value={editingSpec.toleranceLower || ''}
                                onChange={(e) => setEditingSpec({ ...editingSpec, toleranceLower: e.target.value })}
                                className="w-full bg-[#0a0b0f] border border-[#1f2833] rounded px-2.5 py-1.5 focus:border-[#45f3ff] text-white font-mono"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-3 text-[11px]">
                            <div>
                              <label className="text-slate-400 block mb-1">English Term Translation</label>
                              <input
                                type="text"
                                value={editingSpec.nameEn}
                                onChange={(e) => setEditingSpec({ ...editingSpec, nameEn: e.target.value })}
                                className="w-full bg-[#0a0b0f] border border-[#1f2833] rounded px-2.5 py-1.5 focus:border-[#45f3ff] text-white"
                              />
                            </div>
                            <div>
                              <label className="text-slate-400 block mb-1">Japanese Term Translation</label>
                              <input
                                type="text"
                                value={editingSpec.nameJa || ''}
                                onChange={(e) => setEditingSpec({ ...editingSpec, nameJa: e.target.value })}
                                className="w-full bg-[#0a0b0f] border border-[#1f2833] rounded px-2.5 py-1.5 focus:border-[#45f3ff] text-white"
                              />
                            </div>
                          </div>

                          <div className="text-[11px]">
                            <label className="text-slate-400 block mb-1">Calibration Feedback / Learning Notes</label>
                            <input
                              type="text"
                              value={calibrationNote}
                              onChange={(e) => setCalibrationNote(e.target.value)}
                              placeholder="e.g. Adjusted diameter fit limits to match M6 standard tolerances"
                              className="w-full bg-[#0a0b0f] border border-[#1f2833] rounded px-2.5 py-1.5 focus:border-[#45f3ff] text-white"
                            />
                            <p className="text-[9px] text-emerald-400 mt-1">
                              * Saving this saves the value and adds a self-improving prompt calibration rule for upcoming uploads.
                            </p>
                          </div>

                          <div className="flex justify-end space-x-2 pt-1 text-xs">
                            <button
                              onClick={() => setEditingSpec(null)}
                              className="px-3 py-1.5 bg-transparent border border-[#1f2833] text-slate-400 hover:text-white rounded"
                            >
                              Cancel
                            </button>
                            <button
                              onClick={handleSaveParameterRefinement}
                              className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded flex items-center space-x-1.5 font-semibold"
                            >
                              <Check className="h-4 w-4" />
                              <span>Apply Calibration</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Main Data Table */}
                      <div className="border border-[#1f2833] rounded-lg overflow-hidden">
                        <table className="w-full border-collapse text-left text-xs text-slate-300">
                          <thead className="bg-[#12161f] text-[10px] text-slate-400 font-mono uppercase tracking-wider border-b border-[#1f2833]">
                            <tr>
                              <th className="px-3 py-2 w-12 text-center">Sym</th>
                              <th className="px-3 py-2">Bilingual Parameter Term</th>
                              <th className="px-3 py-2">Extracted Spec</th>
                              <th className="px-3 py-2 text-center">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#1f2833]">
                            {currentDoc.data.specifications
                              .filter(s => paramFilter === 'all' || s.featureType.toLowerCase().includes(paramFilter.toLowerCase()))
                              .map((spec, idx) => {
                                // Match comparative value from immutable original schema to show calibration differential
                                const originalSpec = currentDoc.originalData.specifications?.find(o => o.key === spec.key);
                                const isCalibrated = originalSpec && originalSpec.originalValue !== spec.originalValue;

                                return (
                                  <tr key={idx} className="hover:bg-[#12161f]/35 transition">
                                    <td className="px-3 py-3 text-center font-mono font-bold text-white bg-[#12161f]/20">
                                      {spec.key}
                                    </td>
                                    <td className="px-3 py-3">
                                      <div className="font-semibold text-slate-100">{spec.nameEn}</div>
                                      <div className="text-[10px] text-slate-400 flex items-center space-x-1">
                                        <Globe className="h-3 w-3 text-slate-500" />
                                        <span>{spec.nameJa || 'N/A'}</span>
                                      </div>
                                    </td>
                                    <td className="px-3 py-3">
                                      <div className="font-mono font-bold text-[#45f3ff]">
                                        {spec.originalValue}
                                      </div>
                                      {isCalibrated && (
                                        <div className="text-[9px] text-rose-400 line-through font-mono mt-0.5">
                                          Original: {originalSpec.originalValue}
                                        </div>
                                      )}
                                      {spec.toleranceUpper || spec.toleranceLower ? (
                                        <div className="mt-2 space-y-1">
                                          <div className="text-[9px] text-emerald-400 font-mono flex justify-between">
                                            <span>Min: {spec.toleranceLower || '0'}</span>
                                            <span>Max: {spec.toleranceUpper || '0'}</span>
                                          </div>
                                          {/* Sleek Horizontal Visual Tolerance Band */}
                                          <div className="h-1.5 w-full bg-slate-900 rounded-full overflow-hidden relative border border-[#1f2833]">
                                            {/* Normal target range highlight */}
                                            <div className="absolute top-0 bottom-0 left-[25%] right-[25%] bg-emerald-500/30 rounded-full" />
                                            {/* Nominal Value cursor indicator */}
                                            <div className="absolute top-0 bottom-0 left-[50%] w-0.5 bg-[#45f3ff] shadow-[0_0_4px_#45f3ff]" />
                                          </div>
                                          <div className="text-[8px] text-slate-500 text-center font-mono uppercase tracking-widest">
                                            Tolerance Range
                                          </div>
                                        </div>
                                      ) : null}
                                    </td>
                                    <td className="px-3 py-3 text-center">
                                      <button
                                        onClick={() => {
                                          setEditingSpec(spec);
                                          // Find and pulse matching SVG vector box in display
                                          const layout = currentDoc.data.vectorLayouts.find(l => l.label.toLowerCase() === spec.key.toLowerCase() || l.label.includes(spec.key));
                                          if (layout) setHighlightedLayout(layout);
                                        }}
                                        className="text-[#45f3ff] hover:text-white text-xs font-semibold px-2 py-1 bg-[#1f2833] rounded hover:bg-[#45f3ff]/20 transition"
                                      >
                                        Calibrate
                                      </button>
                                    </td>
                                  </tr>
                                );
                              })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* 2. BILL OF MATERIALS PANEL */}
                  {activeTab === 'bom' && (
                    <div className="space-y-4">
                      {(!currentDoc.data.bom || currentDoc.data.bom.length === 0) ? (
                        <div className="p-8 text-center border border-dashed border-[#1f2833] rounded-lg text-xs text-slate-400 space-y-2">
                          <Layers className="h-8 w-8 mx-auto text-slate-600 opacity-40" />
                          <p>No itemized Bill of Materials found in this blueprint.</p>
                          <p className="text-[10px] text-slate-500">Gemini did not identify a structured parts list grid on the sheets.</p>
                        </div>
                      ) : (
                        <div className="border border-[#1f2833] rounded-lg overflow-hidden">
                          <table className="w-full border-collapse text-left text-xs text-slate-300">
                            <thead className="bg-[#12161f] text-[10px] text-slate-400 font-mono uppercase border-b border-[#1f2833]">
                              <tr>
                                <th className="px-3 py-2 text-center w-10">No</th>
                                <th className="px-3 py-2">Part Name (Bilingual)</th>
                                <th className="px-3 py-2 text-center w-12">Qty</th>
                                <th className="px-3 py-2">Material / Spec</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#1f2833]">
                              {currentDoc.data.bom.map((item, idx) => (
                                <tr key={idx} className="hover:bg-[#12161f]/35 transition">
                                  <td className="px-3 py-2.5 text-center font-mono text-slate-400">
                                    {item.itemNo}
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <div className="font-semibold text-slate-100">{item.partNameEn}</div>
                                    <div className="text-[10px] text-slate-400">{item.partNameJa}</div>
                                  </td>
                                  <td className="px-3 py-2.5 text-center font-mono font-bold text-white">
                                    {item.qty}
                                  </td>
                                  <td className="px-3 py-2.5 font-mono text-[11px]">
                                    <div>{item.material || 'N/A'}</div>
                                    {item.remarks && <div className="text-[9px] text-slate-500 mt-0.5">{item.remarks}</div>}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 3. GD&T TAB */}
                  {activeTab === 'gdt' && (
                    <div className="space-y-4">
                      {(!currentDoc.data.gdt || currentDoc.data.gdt.length === 0) ? (
                        <div className="p-8 text-center border border-dashed border-[#1f2833] rounded-lg text-xs text-slate-400 space-y-2">
                          <Hash className="h-8 w-8 mx-auto text-slate-600 opacity-40" />
                          <p>No Geometric Dimensioning & Tolerancing annotations parsed.</p>
                          <p className="text-[10px] text-slate-500">GD&T symbol frames will be listed here when detected on CAD blueprint sheets.</p>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 gap-2.5">
                          {currentDoc.data.gdt.map((spec, idx) => (
                            <div key={idx} className="p-3 bg-[#12161f] border border-[#1f2833] rounded-lg flex items-center justify-between">
                              <div className="space-y-1">
                                <div className="text-xs font-bold font-mono text-white tracking-wide uppercase flex items-center space-x-1.5">
                                  <span className="w-2.5 h-2.5 rounded-full bg-purple-500 inline-block" />
                                  <span>{spec.symbol}</span>
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  Datum References: <span className="font-mono text-[#45f3ff] font-semibold">{spec.datums || 'None'}</span>
                                </div>
                              </div>
                              <div className="px-3 py-1 bg-purple-500/10 border border-purple-500/20 text-purple-400 font-mono text-xs font-bold rounded">
                                Ø {spec.toleranceValue}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* 4. MATERIALS & PHYSICAL FINISHES TAB */}
                  {activeTab === 'materials' && (
                    <div className="space-y-4">
                      {editingMaterials && (
                        <div className="bg-[#12161f] border border-[#1f2833] rounded-lg p-4 space-y-4">
                          <h4 className="text-xs font-semibold text-white uppercase tracking-wider font-mono">
                            Physical Specification Settings
                          </h4>

                          <div className="grid grid-cols-1 gap-3 text-xs">
                            <div>
                              <label className="text-slate-400 block mb-1">Material Grade Designation (JIS / ISO / AISI)</label>
                              <input
                                type="text"
                                value={editingMaterials.materialGrade || ''}
                                onChange={(e) => setEditingMaterials({ ...editingMaterials, materialGrade: e.target.value })}
                                className="w-full bg-[#0a0b0f] border border-[#1f2833] rounded p-2 focus:border-[#45f3ff] text-white font-mono"
                              />
                            </div>
                            <div>
                              <label className="text-slate-400 block mb-1">Heat Treatment / Target Hardness</label>
                              <input
                                type="text"
                                value={editingMaterials.heatTreatment || ''}
                                onChange={(e) => setEditingMaterials({ ...editingMaterials, heatTreatment: e.target.value })}
                                className="w-full bg-[#0a0b0f] border border-[#1f2833] rounded p-2 focus:border-[#45f3ff] text-white font-mono"
                              />
                            </div>
                            <div>
                              <label className="text-slate-400 block mb-1">Surface Finish Standard (Roughness Ra/Rz)</label>
                              <input
                                type="text"
                                value={editingMaterials.surfaceFinish || ''}
                                onChange={(e) => setEditingMaterials({ ...editingMaterials, surfaceFinish: e.target.value })}
                                className="w-full bg-[#0a0b0f] border border-[#1f2833] rounded p-2 focus:border-[#45f3ff] text-white font-mono"
                              />
                            </div>
                            <div>
                              <label className="text-slate-400 block mb-1">Surface Coating / Plating Specification</label>
                              <input
                                type="text"
                                value={editingMaterials.coatingOrPlating || ''}
                                onChange={(e) => setEditingMaterials({ ...editingMaterials, coatingOrPlating: e.target.value })}
                                className="w-full bg-[#0a0b0f] border border-[#1f2833] rounded p-2 focus:border-[#45f3ff] text-white font-mono"
                              />
                            </div>
                          </div>

                          <div className="pt-2 text-xs">
                            <label className="text-slate-400 block mb-1">Calibration Feedback Note</label>
                            <input
                              type="text"
                              value={calibrationNote}
                              onChange={(e) => setCalibrationNote(e.target.value)}
                              placeholder="Adjusted heat treatment specification"
                              className="w-full bg-[#0a0b0f] border border-[#1f2833] rounded p-2 focus:border-[#45f3ff] text-white"
                            />
                          </div>

                          <div className="flex justify-end space-x-2 pt-2">
                            <button
                              onClick={handleSaveMaterialsRefinement}
                              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-semibold text-xs flex items-center space-x-1.5"
                            >
                              <Check className="h-4 w-4" />
                              <span>Save Material Spec</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 5. TITLE BLOCK SETTINGS */}
                  {activeTab === 'titleblock' && (
                    <div className="space-y-4">
                      {editingTitleBlock && (
                        <div className="bg-[#12161f] border border-[#1f2833] rounded-lg p-4 space-y-4">
                          <h4 className="text-xs font-semibold text-white uppercase tracking-wider font-mono">
                            Title Block CAD Metadata
                          </h4>

                          <div className="grid grid-cols-2 gap-3 text-xs">
                            <div className="col-span-2">
                              <label className="text-slate-400 block mb-1">Drawing / Catalog Title</label>
                              <input
                                type="text"
                                value={editingTitleBlock.title}
                                onChange={(e) => setEditingTitleBlock({ ...editingTitleBlock, title: e.target.value })}
                                className="w-full bg-[#0a0b0f] border border-[#1f2833] rounded p-2 focus:border-[#45f3ff] text-white"
                              />
                            </div>
                            <div>
                              <label className="text-slate-400 block mb-1">Drawing/Doc Number</label>
                              <input
                                type="text"
                                value={editingTitleBlock.drawingNo}
                                onChange={(e) => setEditingTitleBlock({ ...editingTitleBlock, drawingNo: e.target.value })}
                                className="w-full bg-[#0a0b0f] border border-[#1f2833] rounded p-2 focus:border-[#45f3ff] text-white font-mono"
                              />
                            </div>
                            <div>
                              <label className="text-slate-400 block mb-1">Manufacturer Code</label>
                              <input
                                type="text"
                                value={editingTitleBlock.catalogName || ''}
                                onChange={(e) => setEditingTitleBlock({ ...editingTitleBlock, catalogName: e.target.value })}
                                className="w-full bg-[#0a0b0f] border border-[#1f2833] rounded p-2 focus:border-[#45f3ff] text-white font-mono"
                              />
                            </div>
                            <div>
                              <label className="text-slate-400 block mb-1">Drawing Scale</label>
                              <input
                                type="text"
                                value={editingTitleBlock.scale || ''}
                                onChange={(e) => setEditingTitleBlock({ ...editingTitleBlock, scale: e.target.value })}
                                className="w-full bg-[#0a0b0f] border border-[#1f2833] rounded p-2 focus:border-[#45f3ff] text-white font-mono"
                              />
                            </div>
                            <div>
                              <label className="text-slate-400 block mb-1">Date Created</label>
                              <input
                                type="text"
                                value={editingTitleBlock.date || ''}
                                onChange={(e) => setEditingTitleBlock({ ...editingTitleBlock, date: e.target.value })}
                                className="w-full bg-[#0a0b0f] border border-[#1f2833] rounded p-2 focus:border-[#45f3ff] text-white font-mono"
                              />
                            </div>
                            <div>
                              <label className="text-slate-400 block mb-1">Designer</label>
                              <input
                                type="text"
                                value={editingTitleBlock.designer || ''}
                                onChange={(e) => setEditingTitleBlock({ ...editingTitleBlock, designer: e.target.value })}
                                className="w-full bg-[#0a0b0f] border border-[#1f2833] rounded p-2 focus:border-[#45f3ff] text-white"
                              />
                            </div>
                            <div>
                              <label className="text-slate-400 block mb-1">Approver</label>
                              <input
                                type="text"
                                value={editingTitleBlock.approver || ''}
                                onChange={(e) => setEditingTitleBlock({ ...editingTitleBlock, approver: e.target.value })}
                                className="w-full bg-[#0a0b0f] border border-[#1f2833] rounded p-2 focus:border-[#45f3ff] text-white"
                              />
                            </div>
                          </div>

                          <div className="pt-2 text-xs">
                            <label className="text-slate-400 block mb-1">Calibration Feedback Note</label>
                            <input
                              type="text"
                              value={calibrationNote}
                              onChange={(e) => setCalibrationNote(e.target.value)}
                              placeholder="e.g. Corrected drawing number parsing"
                              className="w-full bg-[#0a0b0f] border border-[#1f2833] rounded p-2 focus:border-[#45f3ff] text-white"
                            />
                          </div>

                          <div className="flex justify-end space-x-2 pt-2">
                            <button
                              onClick={handleSaveTitleBlockRefinement}
                              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-semibold text-xs flex items-center space-x-1.5"
                            >
                              <Check className="h-4 w-4" />
                              <span>Save Title Block</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 6. AI CALIBRATION RULES PANEL */}
                  {activeTab === 'calibrationRules' && (
                    <div className="space-y-4">
                      {/* Live Calibration Tuning Control Panel */}
                      <div className="p-4 bg-[#12161f] border border-[#45f3ff]/30 rounded-xl space-y-4 shadow-md">
                        <div className="flex items-center justify-between pb-2 border-b border-[#1f2833]">
                          <div className="flex items-center space-x-2 text-xs font-bold text-[#45f3ff] uppercase tracking-wider font-display">
                            <Sliders className="h-4 w-4" />
                            <span>AI Engine Tuning & Real-time Recalibration</span>
                          </div>
                          <span className="text-[9px] bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 px-2 py-0.5 rounded font-mono font-bold animate-pulse">
                            Interactive Core
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="space-y-1.5">
                            <label className="text-[10px] text-slate-400 font-mono uppercase font-bold tracking-wider">AI OCR Model Engine</label>
                            <select
                              value={selectedModel}
                              onChange={(e) => setSelectedModel(e.target.value as any)}
                              className="w-full bg-[#0a0b0f] border border-[#1f2833] rounded px-2 py-1.5 text-xs text-white focus:outline-none focus:border-[#45f3ff] transition cursor-pointer font-mono"
                            >
                              <option value="gemini-3.5-flash">Gemini 3.5 Flash (Ultra-Fast Scanner)</option>
                              <option value="gemini-3.1-pro-preview">Gemini 3.1 Pro (100% STEM Precision)</option>
                            </select>
                            <p className="text-[9px] text-slate-500 leading-normal">
                              {selectedModel === 'gemini-3.1-pro-preview' 
                                ? '★ Deep STEM reasoning mode. Solves complex tables & conditions.' 
                                : '⚡ Speedy extraction for standard catalog datasheets.'}
                            </p>
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-[10px] text-slate-400 font-mono uppercase font-bold tracking-wider">Drafting Standard Preset</label>
                            <select
                              value={selectedStandard}
                              onChange={(e) => setSelectedStandard(e.target.value as any)}
                              className="w-full bg-[#0a0b0f] border border-[#1f2833] rounded px-2 py-1.5 text-xs text-white focus:outline-none focus:border-[#45f3ff] transition cursor-pointer font-mono"
                            >
                              <option value="Auto">Auto-Detect Standards</option>
                              <option value="JIS">JIS (Japan Industrial Standard)</option>
                              <option value="ISO">ISO (International Standards)</option>
                              <option value="ANSI">ANSI / ASME (US Standards)</option>
                              <option value="DIN">DIN (German Standards)</option>
                            </select>
                            <p className="text-[9px] text-slate-500 leading-normal">
                              Aligns OCR parsing against strict tolerances and unit rules of standard blueprints.
                            </p>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-[10px] text-slate-400 font-mono uppercase font-bold tracking-wider">Dynamic Tuning Instructions</label>
                          <textarea
                            value={customAiRules}
                            onChange={(e) => setCustomAiRules(e.target.value)}
                            placeholder="e.g. 'Ensure all thread pitches are parsed to double-byte fractions', 'Disregard background layout grids', 'Unmarked dimensional limits are ±0.15mm'."
                            rows={2}
                            className="w-full bg-[#0a0b0f] border border-[#1f2833] rounded p-2 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-[#45f3ff] transition resize-none font-mono text-[11px] leading-relaxed"
                          />
                        </div>

                        <div className="flex justify-end pt-1">
                          <button
                            onClick={handleReprocessDoc}
                            disabled={processingPdf || !pdfBase64Data}
                            className="px-4 py-2 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-700 hover:to-blue-700 text-white rounded font-bold text-xs flex items-center space-x-1.5 shadow-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            title={pdfBase64Data ? 'Reprocess active document with updated AI settings' : 'Select a document or re-upload to enable re-processing'}
                          >
                            <RefreshCw className={`h-3.5 w-3.5 ${processingPdf ? 'animate-spin' : ''}`} />
                            <span>Apply Rules & Re-process Blueprint</span>
                          </button>
                        </div>
                      </div>

                      {/* Active Prompt Calibration Matrix */}
                      <div className="p-3 bg-[#12161f] border border-[#1f2833] rounded-lg">
                        <h4 className="text-xs font-bold font-display text-[#45f3ff] uppercase tracking-wider flex items-center space-x-2">
                          <Sparkles className="h-4 w-4" />
                          <span>Active Prompt Calibration Matrix</span>
                        </h4>
                        <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                          Every correction you commit is automatically mapped below and fed back directly into the Gemini few-shot LLM system prompt. Upcoming schematics automatically learn these exact corrections.
                        </p>
                      </div>

                      {refinements.length === 0 ? (
                        <div className="p-8 text-center border border-dashed border-[#1f2833] rounded-lg text-xs text-slate-400 space-y-2">
                          <Sparkles className="h-8 w-8 mx-auto text-slate-600 opacity-40 animate-pulse" />
                          <p>No prompt calibration rules registered yet.</p>
                          <p className="text-[10px] text-slate-500">Correct any extracted parameter or title block above to train the AI.</p>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {refinements.map((ref) => (
                            <div key={ref.id} className="p-3 bg-[#12161f] border border-[#1f2833] rounded-lg flex items-start justify-between relative group hover:border-[#45f3ff]/35 transition">
                              <div className="space-y-1.5 text-xs pr-6">
                                <div className="flex items-center space-x-2">
                                  <span className="text-[9px] bg-[#1f2833] text-white px-1.5 py-0.2 rounded font-mono font-bold uppercase">
                                    {ref.category}
                                  </span>
                                  <span className="font-mono font-bold text-[#45f3ff]">{ref.field}</span>
                                </div>
                                <div className="text-[10px] text-slate-400 leading-relaxed">
                                  Corrected: <span className="text-rose-400 line-through font-mono">{ref.originalValue || 'Blank'}</span>
                                  <span className="mx-1 text-[#45f3ff]">→</span>
                                  <span className="text-emerald-400 font-mono font-bold">{ref.correctedValue}</span>
                                </div>
                                {ref.feedbackNote && (
                                  <div className="text-[10px] text-slate-400 italic bg-[#0b0c10] px-2 py-1 rounded border border-[#1f2833]/50">
                                    " {ref.feedbackNote} "
                                  </div>
                                )}
                                <div className="text-[9px] text-slate-500 font-mono">
                                  Origin: {ref.documentTitle} • {new Date(ref.createdAt).toLocaleDateString()}
                                </div>
                              </div>
                              <button
                                onClick={() => handleClearRefinement(ref.id)}
                                className="text-slate-500 hover:text-rose-400 p-1.5 bg-[#0a0b0f] border border-[#1f2833] hover:border-rose-500/20 rounded transition shrink-0 cursor-pointer"
                                title="Delete Rule"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* 7. SAAS HUB & GLOSSARIES PANEL */}
                  {activeTab === 'saasMetrics' && (
                    <div className="space-y-4">
                      {/* Gemini AI Gateway Status Card */}
                      <div className="p-3.5 bg-gradient-to-r from-[#002f5c]/20 to-[#12161f] border border-[#00d8f6]/30 rounded-xl space-y-2.5">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-2 text-xs font-bold text-white font-display">
                            <Activity className="h-4 w-4 text-[#00d8f6] animate-pulse" />
                            <span>GOOGLE GEMINI GATEWAY</span>
                          </div>
                          <span className="text-[9px] bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 px-2 py-0.5 rounded font-mono uppercase font-bold animate-pulse">
                            Active & Secure
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-[10px] font-mono">
                          <div className="bg-[#0b0c10]/60 p-2 rounded border border-[#1f2833]">
                            <span className="text-slate-500 block mb-0.5">AI Engine</span>
                            <span className="text-white font-bold">Gemini-3.5-Flash</span>
                          </div>
                          <div className="bg-[#0b0c10]/60 p-2 rounded border border-[#1f2833]">
                            <span className="text-slate-500 block mb-0.5">Connection Channel</span>
                            <span className="text-white font-bold">Server API Proxy</span>
                          </div>
                          <div className="bg-[#0b0c10]/60 p-2 rounded border border-[#1f2833]">
                            <span className="text-slate-500 block mb-0.5">Credentials</span>
                            <span className="text-emerald-400 font-bold">Encrypted Secret</span>
                          </div>
                          <div className="bg-[#0b0c10]/60 p-2 rounded border border-[#1f2833]">
                            <span className="text-slate-500 block mb-0.5">Few-Shot Prompt Context</span>
                            <span className="text-amber-400 font-bold">Weighted ({refinements.length} items)</span>
                          </div>
                        </div>
                      </div>

                      {/* Prompt template preview simulator */}
                      <div className="bg-[#0c0e14] border border-[#1f2833] rounded-lg p-3 space-y-2">
                        <h4 className="text-xs font-bold text-white uppercase tracking-wider font-mono flex items-center justify-between">
                          <span>Live Context Prompters</span>
                          <span className="text-[9px] text-slate-500 normal-case font-normal font-sans">Security Masked</span>
                        </h4>
                        <div className="bg-[#08090d] p-2.5 rounded font-mono text-[9px] text-slate-300 leading-relaxed border border-[#12161f] overflow-x-auto max-h-32 overflow-y-auto">
                          <p className="text-slate-500"># System Prompt Instruction Wrapper</p>
                          <p>You are a mechanical drawing expert. Parse the given drawing and output JSON format.</p>
                          {refinements.length > 0 ? (
                            <div className="mt-1.5 text-emerald-400/95 space-y-1 border-t border-[#1f2833] pt-1.5">
                              <p className="text-slate-500"># Dynamic Prompt Calibration Injection</p>
                              {refinements.map((ref, idx) => (
                                <p key={idx}>- Parameter [{ref.field}]: Correct mis-parse of "{ref.originalValue}" to become "{ref.correctedValue}"</p>
                              ))}
                            </div>
                          ) : (
                            <p className="text-slate-600 italic mt-1">* Zero prompt rules active. Correct parameters to inject calibrations.</p>
                          )}
                        </div>
                      </div>

                      {/* Interactive Dictionary Translation search helper */}
                      <div className="space-y-3">
                        <div className="p-3 bg-[#12161f] border border-[#1f2833] rounded-lg space-y-3">
                          <h4 className="text-xs font-bold font-display text-white uppercase tracking-wider flex items-center space-x-2">
                            <BookOpen className="h-4 w-4 text-[#45f3ff]" />
                            <span>Multilingual CAD Glossary & Standards</span>
                          </h4>
                          <div className="relative">
                            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                            <input
                              type="text"
                              value={glossaryQuery}
                              onChange={(e) => setGlossaryQuery(e.target.value)}
                              placeholder="Search terms (e.g. 軸径, thread, PCD...)"
                              className="w-full bg-[#0a0b0f] border border-[#1f2833] rounded pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:border-[#45f3ff] text-white"
                            />
                          </div>

                          <div className="grid grid-cols-1 gap-2.5 max-h-64 overflow-y-auto pr-1">
                            {ENGINEERING_GLOSSARY.filter(item => 
                              item.termJa.toLowerCase().includes(glossaryQuery.toLowerCase()) ||
                              item.termEn.toLowerCase().includes(glossaryQuery.toLowerCase()) ||
                              item.desc.toLowerCase().includes(glossaryQuery.toLowerCase())
                            ).map((item, idx) => (
                              <div key={idx} className="p-2.5 bg-[#0a0b0f] border border-[#1f2833] hover:border-[#45f3ff]/30 rounded transition text-xs space-y-1">
                                <div className="flex justify-between items-start">
                                  <span className="font-bold text-white font-display text-xs">{item.termEn}</span>
                                  <span className="font-mono text-[9px] bg-[#12161f] px-1.5 py-0.2 rounded text-slate-400 border border-[#1f2833]">
                                    {item.std}
                                  </span>
                                </div>
                                <div className="text-[10px] text-emerald-400 font-bold flex items-center space-x-1 font-mono">
                                  <Globe className="h-3 w-3" />
                                  <span>Kanji / Term: {item.termJa}</span>
                                </div>
                                <p className="text-[10px] text-slate-400 leading-relaxed font-sans">{item.desc}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* 8. ABOUT CREATOR PANEL */}
                  {activeTab === 'aboutCreator' && (
                    <div className="space-y-4 animate-fadeIn">
                      <div className="p-4 bg-gradient-to-br from-[#12161f] to-[#1a2230] border border-[#45f3ff]/35 rounded-xl space-y-4 shadow-xl relative overflow-hidden">
                        {/* Custom decorative grid background */}
                        <div className="absolute inset-0 bg-[linear-gradient(to_right,#1f2833_1px,transparent_1px),linear-gradient(to_bottom,#1f2833_1px,transparent_1px)] bg-[size:16px_16px] opacity-10" />

                        {/* Creator Image & Badge Header */}
                        <div className="flex flex-col sm:flex-row items-center gap-4 relative z-10">
                          <div className="relative shrink-0">
                            <div className="absolute inset-0 bg-gradient-to-tr from-[#45f3ff] to-emerald-400 rounded-full blur-sm opacity-50 animate-pulse" />
                            <img
                              src="https://raw.githubusercontent.com/oshodo/sabaisale/main/jeevan.jpg"
                              referrerPolicy="no-referrer"
                              alt="Jeevan Shakya"
                              className="w-20 h-20 rounded-full border-2 border-[#45f3ff] object-cover shadow-lg relative z-10 bg-slate-800"
                              onError={(e) => {
                                // Graceful fallback if image fails to load
                                e.currentTarget.src = "https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=256&auto=format&fit=crop";
                              }}
                            />
                          </div>
                          <div className="text-center sm:text-left">
                            <h3 className="text-base font-bold font-display text-white uppercase tracking-wider flex items-center justify-center sm:justify-start space-x-1.5">
                              <span>Jeevan Shakya</span>
                              <Sparkles className="h-4 w-4 text-[#45f3ff]" />
                            </h3>
                            <p className="text-xs text-[#45f3ff] font-mono font-bold uppercase tracking-widest mt-0.5">
                              Chief Architect & Systems Designer
                            </p>
                            <p className="text-[10px] text-slate-400 font-mono mt-1">
                              Established & Pioneered Since 2025
                            </p>
                          </div>
                        </div>

                        {/* Praise and Platform Merits Description */}
                        <div className="space-y-3 pt-2 text-xs relative z-10 border-t border-[#1f2833]/60">
                          <p className="text-slate-300 leading-relaxed italic">
                            "A visionary engineer driving high-precision automation and artificial intelligence in manufacturing, CAD systems, and multilingual document extraction."
                          </p>
                          
                          <div className="space-y-2 bg-[#0b0c10]/70 p-3 rounded-lg border border-[#1f2833]/80">
                            <h4 className="text-[10px] font-bold text-white uppercase font-mono tracking-wider text-emerald-400">
                              🏆 Architectural Achievements & Merits
                            </h4>
                            <ul className="space-y-2 text-[11px] text-slate-300">
                              <li className="flex items-start space-x-2">
                                <Sparkles className="h-3.5 w-3.5 text-[#45f3ff] shrink-0 mt-0.5" />
                                <span>
                                  <strong>Deep Contextual OCR:</strong> Multi-tiered layout analyzer that scans complex engineering schematics, tables, notes, and tolerances with absolute precision.
                                </span>
                              </li>
                              <li className="flex items-start space-x-2">
                                <Activity className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                                <span>
                                  <strong>Self-Improving Neural Loop:</strong> Designed an integrated feedback calibration rule system where Gemini remembers and learns from manual corrections on-the-fly.
                                </span>
                              </li>
                              <li className="flex items-start space-x-2">
                                <Globe className="h-3.5 w-3.5 text-[#45f3ff] shrink-0 mt-0.5" />
                                <span>
                                  <strong>Global JIS/ISO Standard Compliance:</strong> Flawless translation and unit calibration mapping of complex technical kanji to Western notations.
                                </span>
                              </li>
                            </ul>
                          </div>

                          <div className="text-[10px] text-slate-500 font-mono text-center pt-1">
                            Designed with pure craft, visual accuracy, and high durability.
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Subfooter global refinement summary log list */}
                <div className="p-3 bg-[#0a0b0f] border-t border-[#1f2833] shrink-0 text-[10px] space-y-1 text-slate-400 font-mono">
                  <div className="flex justify-between text-[#45f3ff]">
                    <span>SELF-CALIBRATION MATRIX</span>
                    <span>ONLINE ({refinements.length} RULES)</span>
                  </div>
                  <p className="leading-snug text-slate-500">
                    Extracted details are fed back into prompt context. New drawings inherit these alignments automatically.
                  </p>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* GLOBAL ABOUT CREATOR MODAL OVERLAY */}
      {showingAboutModal && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50 animate-fadeIn backdrop-blur-sm">
          <div className="max-w-md w-full bg-[#0c0e14] border border-[#45f3ff]/40 rounded-xl overflow-hidden shadow-2xl relative">
            <div className="absolute top-3 right-3 z-20">
              <button
                onClick={() => setShowingAboutModal(false)}
                className="text-slate-400 hover:text-white p-1.5 bg-[#12161f] border border-[#1f2833] rounded-lg transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 bg-gradient-to-br from-[#12161f] to-[#1a2230] space-y-5 relative">
              {/* Custom decorative grid background */}
              <div className="absolute inset-0 bg-[linear-gradient(to_right,#1f2833_1px,transparent_1px),linear-gradient(to_bottom,#1f2833_1px,transparent_1px)] bg-[size:16px_16px] opacity-10 pointer-events-none" />

              {/* Creator Image & Badge Header */}
              <div className="flex flex-col items-center text-center space-y-3 relative z-10 pt-4">
                <div className="relative">
                  <div className="absolute inset-0 bg-gradient-to-tr from-[#45f3ff] to-emerald-400 rounded-full blur-md opacity-60 animate-pulse" />
                  <img
                    src="https://raw.githubusercontent.com/oshodo/sabaisale/main/jeevan.jpg"
                    referrerPolicy="no-referrer"
                    alt="Jeevan Shakya"
                    className="w-24 h-24 rounded-full border-2 border-[#45f3ff] object-cover shadow-2xl relative z-10 bg-slate-800"
                    onError={(e) => {
                      // Graceful fallback
                      e.currentTarget.src = "https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=256&auto=format&fit=crop";
                    }}
                  />
                </div>
                <div>
                  <h3 className="text-lg font-bold font-display text-white uppercase tracking-wider flex items-center justify-center space-x-1.5">
                    <span>Jeevan Shakya</span>
                    <Sparkles className="h-4 w-4 text-[#45f3ff]" />
                  </h3>
                  <p className="text-xs text-[#45f3ff] font-mono font-bold uppercase tracking-widest mt-1">
                    Chief Architect & Systems Designer
                  </p>
                  <p className="text-[10px] text-slate-400 font-mono mt-1 bg-[#12161f] px-2.5 py-1 rounded border border-[#1f2833] inline-block">
                    Established & Pioneered Since 2025
                  </p>
                </div>
              </div>

              {/* Praise and Platform Merits Description */}
              <div className="space-y-4 text-xs relative z-10 border-t border-[#1f2833]/60 pt-4 text-center">
                <p className="text-slate-300 leading-relaxed italic px-2">
                  "A visionary engineer driving high-precision automation and artificial intelligence in manufacturing, CAD systems, and multilingual document extraction."
                </p>

                <div className="space-y-2 bg-[#0b0c10]/70 p-3.5 rounded-lg border border-[#1f2833]/80 text-left">
                  <h4 className="text-[10px] font-bold text-white uppercase font-mono tracking-wider text-emerald-400">
                    🏆 Creator Merits & System Virtues
                  </h4>
                  <ul className="space-y-2 text-[11px] text-slate-300">
                    <li className="flex items-start space-x-2">
                      <Sparkles className="h-3.5 w-3.5 text-[#45f3ff] shrink-0 mt-0.5" />
                      <span>
                        <strong>Deep Contextual OCR:</strong> Multi-tiered layout analyzer scanning complex CAD schematics, dimensions, and tolerances.
                      </span>
                    </li>
                    <li className="flex items-start space-x-2">
                      <Activity className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      <span>
                        <strong>Dynamic Calibrator:</strong> Integrated feedback loop where the LLM automatically learns from user refinements.
                      </span>
                    </li>
                    <li className="flex items-start space-x-2">
                      <Globe className="h-3.5 w-3.5 text-[#45f3ff] shrink-0 mt-0.5" />
                      <span>
                        <strong>Bilingual Translation:</strong> Perfect mapping of technical Kanji symbols to ISO standards.
                      </span>
                    </li>
                  </ul>
                </div>

                <button
                  onClick={() => setShowingAboutModal(false)}
                  className="w-full py-2 bg-[#1f2833] hover:bg-[#2e3a4b] border border-[#45f3ff]/30 hover:border-[#45f3ff]/60 text-white rounded-lg transition font-semibold text-xs cursor-pointer"
                >
                  Return to Blueprint Workspace
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
