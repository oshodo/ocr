import express from 'express';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';
import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';

dotenv.config();

const PORT = 3000;
const DATA_DIR = path.resolve('.', 'data');
const DOCUMENTS_FILE = path.join(DATA_DIR, 'documents.json');
const REFINEMENTS_FILE = path.join(DATA_DIR, 'refinements.json');

// Initialize directories and databases if they do not exist
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

if (!fs.existsSync(DOCUMENTS_FILE)) {
  fs.writeFileSync(DOCUMENTS_FILE, JSON.stringify([], null, 2), 'utf-8');
}

if (!fs.existsSync(REFINEMENTS_FILE)) {
  fs.writeFileSync(REFINEMENTS_FILE, JSON.stringify([], null, 2), 'utf-8');
}

// Read helper functions
function getDocuments() {
  try {
    return JSON.parse(fs.readFileSync(DOCUMENTS_FILE, 'utf-8'));
  } catch (e) {
    return [];
  }
}

function saveDocuments(docs: any[]) {
  fs.writeFileSync(DOCUMENTS_FILE, JSON.stringify(docs, null, 2), 'utf-8');
}

function getRefinements() {
  try {
    return JSON.parse(fs.readFileSync(REFINEMENTS_FILE, 'utf-8'));
  } catch (e) {
    return [];
  }
}

function saveRefinements(refs: any[]) {
  fs.writeFileSync(REFINEMENTS_FILE, JSON.stringify(refs, null, 2), 'utf-8');
}

// Initialize Gemini Client
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || '',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

async function startServer() {
  const app = express();

  // Increase payload limit for base64 PDFs
  app.use(express.json({ limit: '100mb' }));
  app.use(express.urlencoded({ limit: '100mb', extended: true }));

  // API: Get List of Documents
  app.get('/api/documents', (req, res) => {
    const docs = getDocuments();
    // Return summary details to save bandwidth
    const summary = docs.map((doc: any) => ({
      id: doc.id,
      name: doc.name,
      title: doc.data.titleBlock?.title || 'Unknown Drawing',
      drawingNo: doc.data.titleBlock?.drawingNo || 'N/A',
      material: doc.data.materialsAndFinishes?.materialGrade || 'N/A',
      specsCount: doc.data.specifications?.length || 0,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
      isRefined: doc.isRefined || false
    }));
    res.json(summary);
  });

  // API: Get Document by ID
  app.get('/api/documents/:id', (req, res) => {
    const docs = getDocuments();
    const doc = docs.find((d: any) => d.id === req.params.id);
    if (!doc) {
      return res.status(404).json({ error: 'Document not found' });
    }
    res.json(doc);
  });

  // API: Delete Document
  app.delete('/api/documents/:id', (req, res) => {
    const docs = getDocuments();
    const filtered = docs.filter((d: any) => d.id !== req.params.id);
    saveDocuments(filtered);
    res.json({ success: true });
  });

  // API: Process PDF via Gemini API
  app.post('/api/process-pdf', async (req, res) => {
    try {
      const { name, pdfBase64, aiModel, drawingStandard, customInstructions } = req.body;
      if (!pdfBase64) {
        return res.status(400).json({ error: 'PDF data in base64 is required.' });
      }

      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({
          error: 'GEMINI_API_KEY environment variable is not configured. Please add it to Settings > Secrets.'
        });
      }

      // Read existing refinements to inject as feedback contextual knowledge
      const refinements = getRefinements();
      let contextFeedbackPrompt = '';
      if (refinementListIsNotEmpty(refinements)) {
        contextFeedbackPrompt = `
Here is historical calibration feedback from previous blueprint corrections. Please respect these patterns for spelling, translations, or technical specifications:
${refinementListToPromptText(refinements)}
`;
      }

      // Add engineering standards constraint if specified
      let standardPrompt = '';
      if (drawingStandard && drawingStandard !== 'Auto') {
        standardPrompt = `
CRITICAL COMPLIANCE STANDARD: The blueprint is drawn in accordance with the ${drawingStandard} specifications.
Verify that all dimensional fits (e.g. H7, g6 fits), surface treatments, geometric notations, thread pitches, and technical abbreviations conform strictly to ${drawingStandard} engineering definitions.
`;
      }

      // Add custom user directive rules if specified
      let customInstructionsPrompt = '';
      if (customInstructions && customInstructions.trim() !== '') {
        customInstructionsPrompt = `
CRITICAL DIRECTIVE RULES FROM USER TUNING:
${customInstructions.trim()}
`;
      }

      const prompt = `
Perform an exhaustive engineering OCR and parameter extraction on this mechanical catalog or blueprint.
You must parse both English and Japanese characters with maximum precision.
Preserve exact technical formatting, fractional values (e.g., 3/5, 1/2), uppercase notations, standard tolerance fits (e.g., H7, g6, h8), and surface treatments.

${contextFeedbackPrompt}
${standardPrompt}
${customInstructionsPrompt}

EXTREME EXTRACTION CRITERIA:
1. Drawing Title Block metadata: extract drawing number, title, catalog/manufacturer, scale, sheet, date, designer, and checker/approver.
2. Read ALL General Notes & Conditions: Look for general notes, un-toleranced dimension tables, material specs, or conditional tables on the schematic sheet. Extract all conditions and apply them to construct complete parameters.
3. Every Dimension & Specification: Capture every dimension shown (hole diameters, shaft sizes, PCD pitch circles, keyways, thread specifications, chamfers) with their correct units (mm, degrees, microns), original raw strings, nominal values, and limit tolerances. Ensure fraction values like "3/5" or "1/2" are extracted as-is.
4. Materials, Hardness & Finishes: Correctly parse material grades (S45C, SUS304, SS400, etc.), quench-hardening parameters, surface roughness, and coatings.
5. Bill of Materials (BOM) / Parts List: Scan and parse all items in the tabular BOM.
6. Geometric Dimensioning & Tolerancing (GD&T): Map any geometric features like perpendicularity, flatness, runout, and concentricity with datum references.
7. Vector bounding coordinates: Provide precise [ymin, xmin, ymax, xmax] coordinates from 0 to 1000 for overlay visual representation.

Ensure absolute data integrity. Never omit or skip nested tables or special conditions; extract everything into the returned specifications matrix.
`;

      const responseSchema = {
        type: Type.OBJECT,
        properties: {
          titleBlock: {
            type: Type.OBJECT,
            properties: {
              drawingNo: { type: Type.STRING, description: "Drawing / Document number (e.g., DWG-2026-001, Catalog code)" },
              title: { type: Type.STRING, description: "Bilingual drawing or catalog title" },
              catalogName: { type: Type.STRING, description: "Catalog or Manufacturer name if present" },
              scale: { type: Type.STRING, description: "Drawing scale (e.g., 1:1, 1:5)" },
              sheetNo: { type: Type.STRING, description: "Sheet number/count (e.g., 1/1)" },
              date: { type: Type.STRING, description: "Drawing or release date" },
              designer: { type: Type.STRING, description: "Designer, Draftsman or Engineer name" },
              approver: { type: Type.STRING, description: "Approver or checker name" }
            },
            required: ["drawingNo", "title"]
          },
          specifications: {
            type: Type.ARRAY,
            description: "List of all engineering parameters, dimensions, and catalog specifications",
            items: {
              type: Type.OBJECT,
              properties: {
                key: { type: Type.STRING, description: "The parameter code or key (e.g. D, L, M12, PCD, d, P)" },
                nameEn: { type: Type.STRING, description: "English parameter name (e.g. Shaft Diameter, Pitch)" },
                nameJa: { type: Type.STRING, description: "Japanese parameter name (e.g. 軸径, ピッチ)" },
                originalValue: { type: Type.STRING, description: "The original extracted value with unit (e.g., 25mm, H7, +0.02)" },
                nominalValue: { type: Type.NUMBER, description: "The numeric nominal value if applicable (e.g. 25.0)" },
                unit: { type: Type.STRING, description: "The physical unit of the parameter (e.g. mm, deg, kg, Ra)" },
                toleranceUpper: { type: Type.STRING, description: "Upper tolerance limit (e.g. +0.05, H7)" },
                toleranceLower: { type: Type.STRING, description: "Lower tolerance limit (e.g. -0.02)" },
                featureType: { type: Type.STRING, description: "Category of parameter: dimension, material, thread, tolerance, roughness, hardness, coating, weight, or other" },
                context: { type: Type.STRING, description: "Bilingual technical context where this parameter appears" }
              },
              required: ["key", "nameEn", "originalValue"]
            }
          },
          materialsAndFinishes: {
            type: Type.OBJECT,
            properties: {
              materialGrade: { type: Type.STRING, description: "Material grade in standard notation (e.g. SUS304, S45C, Al6061-T6)" },
              heatTreatment: { type: Type.STRING, description: "Heat treatment specification or hardness (e.g. HRC 50-55, Annealed)" },
              surfaceFinish: { type: Type.STRING, description: "Surface roughness or finish specification (e.g., Ra 1.6, Rz 6.3)" },
              coatingOrPlating: { type: Type.STRING, description: "Coating, plating, or surface treatment (e.g., Nickel Plating, Black Oxide)" }
            }
          },
          bom: {
            type: Type.ARRAY,
            description: "Bill of Materials / Parts list if present in the document",
            items: {
              type: Type.OBJECT,
              properties: {
                itemNo: { type: Type.STRING, description: "Item or index number" },
                partNameEn: { type: Type.STRING, description: "Part name in English" },
                partNameJa: { type: Type.STRING, description: "Part name in Japanese" },
                qty: { type: Type.INTEGER, description: "Quantity of the part" },
                material: { type: Type.STRING, description: "Material or Standard for this part" },
                remarks: { type: Type.STRING, description: "Remarks or notes" }
              },
              required: ["itemNo", "partNameEn", "qty"]
            }
          },
          gdt: {
            type: Type.ARRAY,
            description: "Geometric Dimensioning and Tolerancing (GD&T) specifications",
            items: {
              type: Type.OBJECT,
              properties: {
                symbol: { type: Type.STRING, description: "GD&T Symbol name (e.g. Flatness, Perpendicularity, Concentricity, Runout)" },
                toleranceValue: { type: Type.STRING, description: "Tolerance value (e.g. 0.05)" },
                datums: { type: Type.STRING, description: "Datum references (e.g. A, B-C)" }
              },
              required: ["symbol", "toleranceValue"]
            }
          },
          vectorLayouts: {
            type: Type.ARRAY,
            description: "Bounding box regions of important technical features for interactive overlay highlighting",
            items: {
              type: Type.OBJECT,
              properties: {
                type: { type: Type.STRING, description: "Feature category: TitleBlock, DimensionLabel, BOM, GD&T, TechnicalNote, DrawingView, Contour" },
                label: { type: Type.STRING, description: "Label/value of this feature (e.g., 'M12 H7 Thread', 'Material SUS304')" },
                box: {
                  type: Type.ARRAY,
                  description: "Normalized bounding box [ymin, xmin, ymax, xmax] coordinates from 0 to 1000 representing the region on the PDF page",
                  items: { type: Type.INTEGER }
                },
                pageNumber: { type: Type.INTEGER, description: "The page number (1-indexed) where this feature is located" }
              },
              required: ["type", "label", "box", "pageNumber"]
            }
          }
        },
        required: ["titleBlock", "specifications", "materialsAndFinishes", "vectorLayouts"]
      };

      const pdfPart = {
        inlineData: {
          mimeType: "application/pdf",
          data: pdfBase64,
        },
      };

      // Select dynamic model: default to Fast gemini-3.5-flash unless High-Precision is requested
      const chosenModel = aiModel === 'gemini-3.1-pro-preview' ? 'gemini-3.1-pro-preview' : 'gemini-3.5-flash';

      const response = await ai.models.generateContent({
        model: chosenModel,
        contents: [pdfPart, prompt],
        config: {
          responseMimeType: "application/json",
          responseSchema,
          temperature: 0.0, // Force absolute deterministic parsing for engineering compliance
        }
      });

      const extractedText = response.text;
      if (!extractedText) {
        throw new Error('Gemini did not return any parseable content.');
      }

      const parsedData = JSON.parse(extractedText.trim());

      // Save to database
      const id = 'doc_' + Math.random().toString(36).substr(2, 9);
      const newDoc = {
        id,
        name: name || 'Untitled Blueprint',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        isRefined: false,
        originalData: JSON.parse(JSON.stringify(parsedData)), // Keep original immutable
        data: parsedData
      };

      const docs = getDocuments();
      docs.unshift(newDoc);
      saveDocuments(docs);

      res.json(newDoc);
    } catch (error: any) {
      console.error('Error processing blueprint:', error);
      res.status(500).json({ error: error.message || 'An error occurred during PDF parsing.' });
    }
  });

  // API: Improve / Refine Document Data and Feed Back to refinements db
  app.post('/api/documents/:id/improve', (req, res) => {
    try {
      const { data: updatedData, feedbackNote } = req.body;
      const docs = getDocuments();
      const docIndex = docs.findIndex((d: any) => d.id === req.params.id);

      if (docIndex === -1) {
        return res.status(404).json({ error: 'Document not found' });
      }

      const originalDoc = docs[docIndex];

      // Track modifications and save as refinements to self-improve the OCR engine
      const refinements = getRefinements();
      const documentTitle = originalDoc.data.titleBlock?.title || originalDoc.name;

      // Track title block changes
      if (updatedData.titleBlock) {
        Object.keys(updatedData.titleBlock).forEach(key => {
          const originalVal = originalDoc.originalData.titleBlock?.[key];
          const updatedVal = updatedData.titleBlock[key];
          if (updatedVal && originalVal !== updatedVal) {
            refinements.push({
              id: 'ref_' + Math.random().toString(36).substr(2, 9),
              documentId: originalDoc.id,
              documentTitle,
              category: 'TitleBlock',
              field: key,
              originalValue: String(originalVal || ''),
              correctedValue: String(updatedVal),
              feedbackNote: feedbackNote || 'User manual calibration correction',
              createdAt: new Date().toISOString()
            });
          }
        });
      }

      // Track parameter changes
      if (updatedData.specifications) {
        updatedData.specifications.forEach((spec: any) => {
          const originalSpec = originalDoc.originalData.specifications?.find((s: any) => s.key === spec.key);
          if (originalSpec) {
            if (spec.originalValue !== originalSpec.originalValue) {
              refinements.push({
                id: 'ref_' + Math.random().toString(36).substr(2, 9),
                documentId: originalDoc.id,
                documentTitle,
                category: 'Specification',
                field: spec.key,
                originalValue: String(originalSpec.originalValue || ''),
                correctedValue: String(spec.originalValue),
                feedbackNote: feedbackNote || `Correction for parameter ${spec.key}`,
                createdAt: new Date().toISOString()
              });
            }
          }
        });
      }

      saveRefinements(refinements);

      // Update the document
      originalDoc.data = updatedData;
      originalDoc.isRefined = true;
      originalDoc.updatedAt = new Date().toISOString();

      docs[docIndex] = originalDoc;
      saveDocuments(docs);

      res.json(originalDoc);
    } catch (error: any) {
      console.error('Error saving improvement:', error);
      res.status(500).json({ error: error.message || 'Failed to apply refinements.' });
    }
  });

  // API: Get Refinement Logs/Knowledge Base
  app.get('/api/refinements', (req, res) => {
    res.json(getRefinements());
  });

  // API: Delete Refinement Rule
  app.delete('/api/refinements/:id', (req, res) => {
    const refs = getRefinements();
    const filtered = refs.filter((r: any) => r.id !== req.params.id);
    saveRefinements(filtered);
    res.json({ success: true });
  });

  // Support Vite dev or production static serving
  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.resolve('.', 'dist')));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve('.', 'dist', 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: process.env.DISABLE_HMR !== 'true' },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.use('*', async (req, res, next) => {
      const url = req.originalUrl;
      try {
        let template = fs.readFileSync(path.resolve('.', 'index.html'), 'utf-8');
        template = await vite.transformIndexHtml(url, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Server] Technical OCR reader backend running on http://localhost:${PORT}`);
  });
}

// Prompt helper for refinements feedback loop
function refinementListIsNotEmpty(refinements: any[]) {
  return refinements && refinements.length > 0;
}

function refinementListToPromptText(refinements: any[]) {
  // Aggregate distinct corrections to prevent token bloat
  const list = refinements.slice(-15); // Send the latest 15 calibrations
  return list.map((ref: any) => {
    return `- On Category [${ref.category}] for field/parameter [${ref.field}]: Corrected original mis-parse/spelling of "${ref.originalValue}" to become "${ref.correctedValue}".`;
  }).join('\n');
}

startServer().catch((err) => {
  console.error('[Server Start Failure]', err);
});
