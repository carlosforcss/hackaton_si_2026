import { t, tEnum } from "../../i18n";
import type { FlowDefinition, FlowStep } from "../../lib/definition";
import { CheckList, NumberInput, StringList } from "./controls";
import { Check, Field, Input, Select, Textarea } from "../ui";

type Props = {
  step: FlowStep;
  definition: FlowDefinition;
  readOnly: boolean;
  /** Merges into `config`; members set to `undefined` are removed. */
  setConfig: (patch: Record<string, unknown>) => void;
};

const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);
const text = (value: unknown): string => (typeof value === "string" ? value : "");
const count = (value: unknown): number | undefined => (typeof value === "number" ? value : undefined);

const APPROVAL_OPTIONS = ["approve", "reject", "request_changes"] as const;
const SIGNATURE_METHODS = ["drawn", "otp", "efirma"] as const;

function configOptions(definition: FlowDefinition, step: FlowStep) {
  return {
    requirements: definition.requirements.map((requirement) => ({ value: requirement.key, label: requirement.label || requirement.key })),
    fields: definition.fields.map((field) => ({ value: field.key, label: field.label || field.key })),
    steps: definition.steps
      .filter((other) => other.key !== step.key)
      .map((other) => ({ value: other.key, label: other.name || other.key })),
    roles: definition.party_roles.map((role) => ({ value: role.role, label: role.label || role.role })),
  };
}

/** Per-kind configuration, written by hand from `$defs.cfg_*` in definition.schema.json. */
export function StepConfigForm({ step, definition, readOnly, setConfig }: Props) {
  const config = step.config;
  const options = configOptions(definition, step);
  const noRequirements = t("designer.cfg.noRequirements");
  const noFields = t("designer.cfg.noFields");

  switch (step.kind) {
    case "document_upload":
      return (
        <>
          <CheckList
            legend={t("designer.cfg.fulfills")}
            options={options.requirements}
            values={strings(config.fulfills)}
            onChange={(fulfills) => setConfig({ fulfills })}
            empty={noRequirements}
            disabled={readOnly}
          />
          <Field label={t("designer.cfg.maxFiles")} required={false}>
            {(props) => (
              <NumberInput
                {...props}
                value={count(config.max_files_per_document)}
                onChange={(value) => setConfig({ max_files_per_document: value })}
                disabled={readOnly}
              />
            )}
          </Field>
        </>
      );

    case "photo_capture":
      return (
        <>
          <CheckList
            legend={t("designer.cfg.fulfills")}
            options={options.requirements}
            values={strings(config.fulfills)}
            onChange={(fulfills) => setConfig({ fulfills })}
            empty={noRequirements}
            disabled={readOnly}
          />
          <Field label={t("designer.cfg.guidance")} required={false} helper={t("designer.cfg.guidanceHelp")}>
            {(props) => (
              <Textarea
                {...props}
                rows={2}
                disabled={readOnly}
                value={text(config.guidance)}
                onChange={(event) => setConfig({ guidance: event.target.value || undefined })}
              />
            )}
          </Field>
          <Field label={t("designer.cfg.minPhotos")} required={false}>
            {(props) => (
              <NumberInput {...props} value={count(config.min_photos)} onChange={(value) => setConfig({ min_photos: value })} disabled={readOnly} />
            )}
          </Field>
          <Check
            label={t("designer.cfg.cameraOnly")}
            disabled={readOnly}
            checked={config.camera_only !== false}
            onChange={(event) => setConfig({ camera_only: event.target.checked })}
          />
          <Check
            label={t("designer.cfg.geolocation")}
            disabled={readOnly}
            checked={config.require_geolocation === true}
            onChange={(event) => setConfig({ require_geolocation: event.target.checked })}
          />
        </>
      );

    case "e_signature": {
      const source = text(config.document_from);
      const origin = source.startsWith("doc:") ? "doc" : source.startsWith("template:") ? "template" : "";
      const documentKey = source.startsWith("doc:") ? source.slice(4) : "";
      return (
        <>
          <Field label={t("designer.cfg.signOrigin")}>
            {(props) => (
              <Select
                {...props}
                disabled={readOnly}
                value={origin}
                onChange={(event) => {
                  const next = event.target.value;
                  setConfig({ document_from: next === "doc" ? `doc:${options.requirements[0]?.value ?? ""}` : next === "template" ? "template:" : undefined });
                }}
              >
                <option value="">{t("designer.cfg.choose")}</option>
                <option value="template">{t("designer.cfg.signTemplate")}</option>
                <option value="doc">{t("designer.cfg.signDocument")}</option>
              </Select>
            )}
          </Field>
          {origin === "template" && (
            <Field label={t("designer.cfg.templateId")} helper={t("designer.cfg.templateIdHelp")}>
              {(props) => (
                <Input
                  {...props}
                  className="mono"
                  disabled={readOnly}
                  value={source.slice("template:".length)}
                  onChange={(event) => setConfig({ document_from: `template:${event.target.value}` })}
                />
              )}
            </Field>
          )}
          {origin === "doc" && (
            <Field label={t("designer.cfg.signDocumentPick")}>
              {(props) => (
                <Select {...props} disabled={readOnly} value={documentKey} onChange={(event) => setConfig({ document_from: `doc:${event.target.value}` })}>
                  <option value="">{t("designer.cfg.choose")}</option>
                  {options.requirements.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          )}
          <Field label={t("designer.cfg.produces")}>
            {(props) => (
              <Select {...props} disabled={readOnly} value={text(config.produces)} onChange={(event) => setConfig({ produces: event.target.value || undefined })}>
                <option value="">{t("designer.cfg.choose")}</option>
                {options.requirements.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={t("designer.cfg.method")} required={false}>
            {(props) => (
              <Select {...props} disabled={readOnly} value={text(config.method) || "drawn"} onChange={(event) => setConfig({ method: event.target.value })}>
                {SIGNATURE_METHODS.map((method) => (
                  <option key={method} value={method}>
                    {tEnum("designer.method", method)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <CheckList
            legend={t("designer.cfg.signers")}
            options={options.roles}
            values={strings(config.signers)}
            onChange={(signers) => setConfig({ signers })}
            disabled={readOnly}
          />
        </>
      );
    }

    case "approval": {
      const show = (config.show && typeof config.show === "object" ? config.show : {}) as Record<string, unknown>;
      const setShow = (patch: Record<string, unknown>) => setConfig({ show: { ...show, ...patch } });
      const allFields = show.fields === true;
      return (
        <>
          <Check
            label={t("designer.cfg.showAllFields")}
            disabled={readOnly}
            checked={allFields}
            onChange={(event) => setShow({ fields: event.target.checked ? true : [] })}
          />
          {!allFields && (
            <CheckList
              legend={t("designer.cfg.showFields")}
              options={options.fields}
              values={strings(show.fields)}
              onChange={(fields) => setShow({ fields })}
              empty={noFields}
              disabled={readOnly}
            />
          )}
          <CheckList
            legend={t("designer.cfg.showDocuments")}
            options={options.requirements}
            values={strings(show.documents)}
            onChange={(documents) => setShow({ documents })}
            empty={noRequirements}
            disabled={readOnly}
          />
          <CheckList
            legend={t("designer.cfg.showSteps")}
            options={options.steps}
            values={strings(show.steps)}
            onChange={(steps) => setShow({ steps })}
            disabled={readOnly}
          />
          <CheckList
            legend={t("designer.cfg.options")}
            options={APPROVAL_OPTIONS.map((option) => ({ value: option, label: tEnum("designer.option", option) }))}
            values={config.options === undefined ? [...APPROVAL_OPTIONS] : strings(config.options)}
            onChange={(next) => setConfig({ options: next })}
            disabled={readOnly}
          />
          <Field label={t("designer.cfg.quorum")} required={false} helper={t("designer.cfg.quorumHelp")}>
            {(props) => <NumberInput {...props} value={count(config.quorum)} onChange={(value) => setConfig({ quorum: value })} disabled={readOnly} />}
          </Field>
        </>
      );
    }

    case "external_action":
      return (
        <>
          <Field label={t("designer.cfg.instructions")}>
            {(props) => (
              <Textarea {...props} rows={3} disabled={readOnly} value={text(config.instructions)} onChange={(event) => setConfig({ instructions: event.target.value })} />
            )}
          </Field>
          <Field label={t("designer.cfg.platform")} required={false} helper={t("designer.cfg.platformHelp")}>
            {(props) => (
              <Input {...props} disabled={readOnly} value={text(config.platform)} onChange={(event) => setConfig({ platform: event.target.value || undefined })} />
            )}
          </Field>
          <Field label={t("designer.cfg.platformUrl")} required={false}>
            {(props) => (
              <Input {...props} type="url" disabled={readOnly} value={text(config.platform_url)} onChange={(event) => setConfig({ platform_url: event.target.value || undefined })} />
            )}
          </Field>
          <Field label={t("designer.cfg.referenceField")} required={false} helper={t("designer.cfg.referenceFieldHelp")}>
            {(props) => (
              <Select {...props} disabled={readOnly} value={text(config.reference_field)} onChange={(event) => setConfig({ reference_field: event.target.value || undefined })}>
                <option value="">{t("designer.cfg.none")}</option>
                {options.fields.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <CheckList
            legend={t("designer.cfg.fulfillsEvidence")}
            options={options.requirements}
            values={strings(config.fulfills)}
            onChange={(fulfills) => setConfig({ fulfills: fulfills.length ? fulfills : undefined })}
            empty={noRequirements}
            disabled={readOnly}
          />
        </>
      );

    case "form":
      return (
        <CheckList
          legend={t("designer.cfg.captures")}
          options={options.fields}
          values={strings(config.captures)}
          onChange={(captures) => setConfig({ captures })}
          empty={noFields}
          disabled={readOnly}
        />
      );

    case "checklist":
      return (
        <StringList
          legend={t("designer.cfg.items")}
          values={strings(config.items)}
          onChange={(items) => setConfig({ items })}
          addLabel={t("designer.cfg.addItem")}
          itemLabel={(index) => t("designer.cfg.item", { n: index })}
          disabled={readOnly}
        />
      );
  }
}
