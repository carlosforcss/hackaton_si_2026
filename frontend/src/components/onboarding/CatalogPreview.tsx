import { useQuery } from "@tanstack/react-query";
import { t, type MessageKey } from "../../i18n";
import { DOCUMENT_CATEGORIES } from "../../lib/documentCategories";
import { fetchDocumentTypes } from "../../lib/documentTypes";
import { useProgress } from "../../mocks/onboarding";
import { Skeleton } from "../ui";

/** The document catalog the entity starts with, grouped by the categories chosen so far. */
export function CatalogPreview({ userId }: { userId: number }) {
  const { categories } = useProgress(userId);
  const query = useQuery({ queryKey: ["document-types"], queryFn: fetchDocumentTypes });

  if (categories.length === 0) return <p className="ink-2">{t("onboarding.tipos.previewEmpty")}</p>;
  if (query.isPending) return <Skeleton rows={6} height={20} />;
  if (query.isError) return <p className="field-error">{t("onboarding.tipos.previewError")}</p>;

  const names = new Map(query.data.filter((type) => type.archived_at === null).map((type): [string, string] => [type.key, type.name]));
  return (
    <>
      <p className="onb-preview-label">{t("onboarding.tipos.previewTitle")}</p>
      {categories.map((category) => {
        const documents = (DOCUMENT_CATEGORIES[category] ?? []).filter((key) => names.has(key));
        return (
          <section key={category} className="onb-group">
            <h3 className="t-h3">{t(`onboarding.category.${category}` as MessageKey)}</h3>
            {documents.length === 0 ? (
              <p className="ink-2">{t("onboarding.tipos.previewNone")}</p>
            ) : (
              <ul>
                {documents.map((key) => (
                  <li key={key}>{names.get(key)}</li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </>
  );
}
