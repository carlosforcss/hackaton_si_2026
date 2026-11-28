/** Starting document catalog per flow category (document type keys). Drives the onboarding preview. */
export const DOCUMENT_CATEGORIES: Record<string, string[]> = {
  financiero: [
    "ine", "curp", "csf", "acta_constitutiva", "poder_notarial", "comprobante_domicilio",
    "estado_cuenta", "estados_financieros", "reporte_buro", "fotos_negocio", "contrato",
  ],
  proveedores_cumplimiento: [
    "csf", "opinion_32d", "acta_constitutiva", "poder_notarial", "constancia_repse",
    "estado_cuenta", "comprobante_domicilio", "ine",
  ],
  gobierno: ["ine", "pasaporte", "curp", "comprobante_domicilio", "acuse_externo"],
  recursos_humanos: ["ine", "curp", "comprobante_domicilio", "constancia_repse", "contrato"],
  inmobiliario: ["ine", "poder_notarial", "contrato", "comprobante_domicilio", "acta_constitutiva"],
  seguros: ["ine", "curp", "comprobante_domicilio", "contrato", "fotos_negocio"],
};

export const CATEGORY_KEYS = Object.keys(DOCUMENT_CATEGORIES);
