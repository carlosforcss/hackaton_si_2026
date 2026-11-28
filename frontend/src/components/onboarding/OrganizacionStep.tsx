import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { t, type MessageKey } from "../../i18n";
import { reachStep } from "../../mocks/onboarding";
import {
  ORG_COLOR_PRESETS,
  orgProfileStore,
  slugify,
  updateOrgProfile,
  useOrgProfile,
  type OrgColorKey,
} from "../../mocks/orgProfile";
import { Button, Field, Input } from "../ui";
import { StepFooter } from "./StepFooter";
import type { StepProps } from "./types";
import { useDebouncedSave } from "./useDebouncedSave";

const RFC = /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const LOGO_TYPES = ["image/png", "image/jpeg", "image/svg+xml"];
const LOGO_MAX_BYTES = 512 * 1024;

const schema = z.object({
  legalName: z.string().trim().min(1, t("onboarding.organizacion.errors.legalName")),
  tradeName: z.string(),
  rfc: z.string().regex(RFC, t("onboarding.organizacion.errors.rfc")),
  slug: z.string().regex(SLUG, t("onboarding.organizacion.errors.slug")),
  slugEdited: z.boolean(),
});
type Values = z.infer<typeof schema>;

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function OrganizacionStep({ userId, entityName, go, setDrafts }: StepProps) {
  const profile = useOrgProfile();
  const [logoError, setLogoError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const stored = orgProfileStore.get();
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    defaultValues: {
      legalName: stored.legalName || entityName,
      tradeName: stored.tradeName,
      rfc: stored.rfc,
      slug: stored.slug,
      slugEdited: stored.slugEdited,
    },
  });

  const [legalName, tradeName, rfc, slug, slugEdited] = watch(["legalName", "tradeName", "rfc", "slug", "slugEdited"]);

  // The slug follows the name until the user edits it by hand.
  useEffect(() => {
    if (!slugEdited) setValue("slug", slugify(tradeName.trim() || legalName.trim()));
  }, [legalName, tradeName, slugEdited, setValue]);

  const values = useMemo(
    () => ({ legalName, tradeName, rfc, slug, slugEdited }),
    [legalName, tradeName, rfc, slug, slugEdited],
  );
  useEffect(() => setDrafts({ org: values }), [values, setDrafts]);
  useEffect(() => () => setDrafts({ org: {} }), [setDrafts]);
  const flush = useDebouncedSave(values, updateOrgProfile);

  async function onLogo(file: File | undefined) {
    if (!file) return;
    setLogoError(null);
    if (!LOGO_TYPES.includes(file.type)) return setLogoError(t("onboarding.organizacion.logoType"));
    if (file.size > LOGO_MAX_BYTES) return setLogoError(t("onboarding.organizacion.logoTooBig"));
    try {
      updateOrgProfile({ logo: await readAsDataUrl(file) });
    } catch {
      setLogoError(t("onboarding.organizacion.logoRead"));
    }
  }

  function onSubmit() {
    flush();
    reachStep(userId, 1);
    go("tipos");
  }

  const rfcField = register("rfc");
  const slugField = register("slug");

  return (
    <form className="onb-form" onSubmit={handleSubmit(onSubmit)} noValidate>
      <Field label={t("onboarding.organizacion.legalName")} required error={errors.legalName?.message}>
        {(control) => <Input {...control} autoComplete="organization" maxLength={200} {...register("legalName")} />}
      </Field>
      <Field label={t("onboarding.organizacion.tradeName")} required={false}>
        {(control) => <Input {...control} maxLength={200} {...register("tradeName")} />}
      </Field>
      <Field
        label={t("onboarding.organizacion.rfc")}
        required
        helper={t("onboarding.organizacion.rfcHelper")}
        error={errors.rfc?.message}
      >
        {(control) => (
          <Input
            {...control}
            className="mono"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={13}
            {...rfcField}
            onChange={(event) => {
              event.target.value = event.target.value.toUpperCase().replace(/\s/g, "");
              return rfcField.onChange(event);
            }}
          />
        )}
      </Field>
      <Field
        label={t("onboarding.organizacion.slug")}
        required
        helper={t("onboarding.organizacion.slugHelper")}
        error={errors.slug?.message}
      >
        {(control) => (
          <div className="onb-slug">
            <span className="onb-slug-prefix" aria-hidden="true">
              {t("onboarding.organizacion.slugPrefix")}
            </span>
            <Input
              {...control}
              spellCheck={false}
              maxLength={40}
              {...slugField}
              onChange={(event) => {
                event.target.value = event.target.value.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
                setValue("slugEdited", event.target.value !== "");
                return slugField.onChange(event);
              }}
            />
          </div>
        )}
      </Field>

      <div className="field">
        <span className="field-label" id="onb-logo-label">
          {t("onboarding.organizacion.logo")} <span className="field-optional">{t("common.optional")}</span>
        </span>
        <div className="onb-logo">
          <div className="onb-logo-box">
            {profile.logo && <img src={profile.logo} alt={t("onboarding.organizacion.logoAlt")} />}
          </div>
          <input
            ref={fileInput}
            className="onb-file"
            type="file"
            accept="image/png,image/jpeg,image/svg+xml"
            tabIndex={-1}
            aria-labelledby="onb-logo-label"
            onChange={(event) => {
              void onLogo(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
          <Button onClick={() => fileInput.current?.click()}>
            {profile.logo ? t("onboarding.organizacion.logoReplace") : t("onboarding.organizacion.logoChoose")}
          </Button>
          {profile.logo && (
            <Button variant="ghost" onClick={() => updateOrgProfile({ logo: null })}>
              {t("onboarding.organizacion.logoRemove")}
            </Button>
          )}
        </div>
        <p className={logoError ? "field-error" : "field-helper"} role={logoError ? "alert" : undefined}>
          {logoError ?? t("onboarding.organizacion.logoHelper")}
        </p>
      </div>

      <div className="field">
        <span className="field-label" id="onb-color-label">
          {t("onboarding.organizacion.color")}
        </span>
        <div className="onb-colors" role="radiogroup" aria-labelledby="onb-color-label">
          {ORG_COLOR_PRESETS.map((preset) => (
            <button
              key={preset.key}
              type="button"
              role="radio"
              aria-checked={profile.color === preset.key}
              aria-label={t(`onboarding.color.${preset.key}` as MessageKey)}
              title={t(`onboarding.color.${preset.key}` as MessageKey)}
              className="onb-color"
              style={{ background: preset.hex }}
              onClick={() => updateOrgProfile({ color: preset.key as OrgColorKey })}
            />
          ))}
        </div>
        <p className="field-helper">{t("onboarding.organizacion.colorHelper")}</p>
      </div>

      <StepFooter />
    </form>
  );
}
