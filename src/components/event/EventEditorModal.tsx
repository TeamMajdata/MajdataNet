import { useMemo, useState, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import FormField from '@/components/admin/FormField';
import Modal from '@/components/ui/Modal';
import { endpoints } from '@/config/api';
import { EVENT_CATEGORY_I18N_KEYS, type Event, type EventCategory, type EventType } from '@/types/event';
import { ApiError, apiRequest } from '@/utils/apiClient';
import {
  EVENT_FORM_ERRORS, EVENT_TYPES, emptyEventForm, toEventForm, toEventRequest, validateEventForm,
  type EventFormErrorKey, type EventFormErrors, type EventFormField, type EventFormValues,
} from '@/utils/eventForm';
import { EVENT_IMAGE_ACCEPT, EVENT_IMAGE_MAX_BYTES, uploadEventImage } from '@/utils/eventImage';
import EventBanner from './EventBanner';

interface EventEditorModalProps {
  /** 是否显示；关闭动画播完后会调用 onExited。 */
  open: boolean;
  /** 要编辑的活动；不传则新建。 */
  event?: Event;
  /** 已有活动的 ID，新建时用来提前发现重复。 */
  existingIds: ReadonlySet<string>;
  onClose: () => void;
  /** 关闭动画播完，可以卸载这个组件了。 */
  onExited: () => void;
  onSaved: (event: Event, created: boolean) => void;
  /**
   * 自定义提交，例如主办方把活动作为申请提交；不传则直接写入 api/event。
   * 返回要交给 onSaved 的活动；抛出的错误由弹窗提示，表单保持打开。
   */
  onSubmit?: (event: Event, creating: boolean) => Promise<Event>;
  /** 弹窗标题，默认按新建或编辑显示。 */
  title?: string;
  /** 提交按钮的文字，默认“保存”。 */
  submitLabel?: string;
}

const typeLabelKeys = {
  outerLink: 'admin/EventsAdminPage.TypeOuterLink',
  eventTag: 'admin/EventsAdminPage.TypeEventTag',
  space: 'admin/EventsAdminPage.TypeSpace',
  season: 'admin/EventsAdminPage.TypeSeason',
} as const satisfies Record<EventType, string>;

const assetHintKeys = {
  outerLink: 'admin/EventsAdminPage.AssetHintOuterLink',
  eventTag: 'admin/EventsAdminPage.AssetHintEventTag',
  space: 'admin/EventsAdminPage.AssetHintSpace',
  season: 'admin/EventsAdminPage.AssetHintSeason',
} as const satisfies Record<EventType, string>;

const fileInputClass = 'w-full rounded-lg bg-white/5 border border-white/15 px-2 py-1.5 text-[#a0a0a0] text-sm outline-none focus:border-white/40 disabled:opacity-60 cursor-pointer file:mr-3 file:px-3 file:py-1 file:border-0 file:rounded-md file:bg-white/10 file:text-[#e5e5e5] file:text-sm file:cursor-pointer';
const inputClass = 'w-full rounded-lg bg-white/5 border border-white/15 px-3 py-2 text-[#e5e5e5] text-sm outline-none focus:border-white/40 disabled:opacity-60';

/**
 * 新建或编辑一个活动，左侧表单、右侧横幅预览；横幅选中后立刻上传到 api/eventimage，保存时默认直接调用 api/event。
 * 表单内容在挂载时由 event 初始化，所以每次打开都要重新挂载（由 onExited 通知父组件卸载）。
 */
export default function EventEditorModal({ open, event, existingIds, onClose, onExited, onSaved, onSubmit, title, submitLabel }: EventEditorModalProps) {
  const { t } = useTranslation();
  const creating = event === undefined;
  const [values, setValues] = useState<EventFormValues>(() => (event ? toEventForm(event) : emptyEventForm()));
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<EventFormErrors>({});
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  // 上传被拒的原因：选完文件就显示，不用等点保存。
  const [imageError, setImageError] = useState<EventFormErrorKey>();

  const errors = useMemo<EventFormErrors>(() => {
    const result = validateEventForm(values);
    if (creating && !result.id && existingIds.has(values.id.trim())) result.id = EVENT_FORM_ERRORS.idTaken;
    return { ...result, ...serverErrors };
  }, [values, creating, existingIds, serverErrors]);
  const shownError = (field: EventFormField) => (submitted && errors[field] ? t(errors[field]) : undefined);

  const preview = useMemo<Event>(() => {
    const request = toEventRequest(values);
    // 时间还没填好时用当前时间，预览里的“多久以前”才不会显示成无效日期。
    const now = new Date().toISOString();
    return {
      ...request,
      createDate: errors.start ? now : request.createDate,
      endDate: errors.end ? now : request.endDate,
    };
  }, [values, errors.start, errors.end]);

  const update = <K extends EventFormField>(field: K, value: EventFormValues[K]) => {
    setValues((current) => ({ ...current, [field]: value }));
    if (serverErrors[field]) {
      setServerErrors((current) => {
        const rest = { ...current };
        delete rest[field];
        return rest;
      });
    }
  };

  const uploadImage = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > EVENT_IMAGE_MAX_BYTES) {
      setImageError(EVENT_FORM_ERRORS.imageTooLarge);
      return;
    }
    setImageError(undefined);
    setUploading(true);
    try {
      update('imageKey', await uploadEventImage(file));
    } catch (error) {
      if (error instanceof ApiError && error.status === 413) {
        setImageError(EVENT_FORM_ERRORS.imageTooLarge);
      } else if (error instanceof ApiError && error.status === 415) {
        setImageError(EVENT_FORM_ERRORS.imageFormat);
      } else if (error instanceof ApiError && error.status === 403) {
        toast.error(t('admin/EventsAdminPage.NoPermissionToSave'));
      } else {
        toast.error(t('admin/EventsAdminPage.UploadFailed', { message: error instanceof Error ? error.message : String(error) }));
      }
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    setSubmitted(true);
    if (Object.keys(errors).length > 0 || saving || uploading) return;
    setSaving(true);
    const body = toEventRequest(values);
    try {
      const saved = onSubmit
        ? await onSubmit(body, creating)
        : await apiRequest<Event>(creating ? endpoints.event.list : endpoints.event.item(body.id), {
          method: creating ? 'POST' : 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
      onSaved(saved, creating);
    } catch (error) {
      if (error instanceof ApiError && error.status === 409 && !onSubmit) {
        setServerErrors({ id: EVENT_FORM_ERRORS.idTaken });
      } else if (error instanceof ApiError && error.status === 409) {
        // 申请的冲突不止 ID 被占用（例如该活动已有待审批的申请，或申请已被处理），所以把后端的说明也显示出来。
        if (creating) setServerErrors({ id: EVENT_FORM_ERRORS.idTaken });
        toast.error(t('admin/EventsAdminPage.SaveFailed', { message: error.message }));
      } else if (error instanceof ApiError && error.status === 403) {
        toast.error(t('admin/EventsAdminPage.NoPermissionToSave'));
      } else {
        toast.error(t('admin/EventsAdminPage.SaveFailed', { message: error instanceof Error ? error.message : String(error) }));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      onExitComplete={onExited}
      // 保存中不让 Esc 或点遮罩关掉，免得请求还没回来表单就没了
      dismissible={!saving}
      scrollable
      labelledBy="event-editor-title"
      className="p-5 sm:p-8 max-w-6xl"
    >
      <h2 id="event-editor-title" className="m-0 mb-6 font-semibold text-white! text-xl! text-left!">
        {title ?? (creating ? t('admin/EventsAdminPage.CreateTitle') : t('admin/EventsAdminPage.EditTitle'))}
      </h2>
      <form
        className="gap-8 grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
        noValidate
        onSubmit={(e) => { e.preventDefault(); void save(); }}
      >
        <div className="gap-4 grid sm:grid-cols-2">
          <FormField label={t('admin/EventsAdminPage.FieldId')} hint={t('admin/EventsAdminPage.FieldIdHint')} error={shownError('id')}>
            <input name="id" className={inputClass} value={values.id} disabled={!creating} autoComplete="off"
              onChange={(e) => update('id', e.target.value)} />
          </FormField>
          <FormField label={t('admin/EventsAdminPage.FieldCategory')}>
            <select name="category" className={inputClass} value={values.category}
              onChange={(e) => update('category', Number(e.target.value) as EventCategory)}>
              {EVENT_CATEGORY_I18N_KEYS.slice(1).map((key, index) => (
                <option key={key} value={index + 1} className="bg-[rgb(24,24,30)]">{t(key)}</option>
              ))}
            </select>
          </FormField>
          <div className="sm:col-span-2">
            <FormField label={t('admin/EventsAdminPage.FieldTitle')} error={shownError('title')}>
              <input name="title" className={inputClass} value={values.title} onChange={(e) => update('title', e.target.value)} />
            </FormField>
          </div>
          <FormField label={t('admin/EventsAdminPage.FieldType')}>
            <select name="type" className={inputClass} value={values.type}
              onChange={(e) => update('type', e.target.value as EventType)}>
              {EVENT_TYPES.map((type) => (
                <option key={type} value={type} className="bg-[rgb(24,24,30)]">{t(typeLabelKeys[type])}</option>
              ))}
            </select>
          </FormField>
          <FormField label={t('admin/EventsAdminPage.FieldAsset')} hint={t(assetHintKeys[values.type])} error={shownError('asset')}>
            <input name="asset" className={inputClass} value={values.asset} autoComplete="off"
              onChange={(e) => update('asset', e.target.value)} />
          </FormField>
          <FormField
            label={t('admin/EventsAdminPage.FieldImage')}
            hint={uploading ? t('admin/EventsAdminPage.Uploading') : t('admin/EventsAdminPage.FieldImageHint')}
            error={imageError ? t(imageError) : shownError('imageKey')}
          >
            <input name="image" type="file" accept={EVENT_IMAGE_ACCEPT} className={fileInputClass} disabled={uploading || saving}
              onChange={(e) => void uploadImage(e)} />
          </FormField>
          <FormField label={t('admin/EventsAdminPage.FieldAlt')} error={shownError('alt')}>
            <input name="alt" className={inputClass} value={values.alt} onChange={(e) => update('alt', e.target.value)} />
          </FormField>
          <FormField label={t('admin/EventsAdminPage.FieldStart')} error={shownError('start')}>
            <input name="start" type="datetime-local" step="1" className={`${inputClass} scheme-dark`} value={values.start}
              onChange={(e) => update('start', e.target.value)} />
          </FormField>
          <FormField label={t('admin/EventsAdminPage.FieldEnd')} error={shownError('end')}>
            <input name="end" type="datetime-local" step="1" className={`${inputClass} scheme-dark`} value={values.end}
              onChange={(e) => update('end', e.target.value)} />
          </FormField>
          <div className="sm:col-span-2">
            <FormField label={t('admin/EventsAdminPage.FieldDescription')}>
              <textarea name="description" rows={5} className={`${inputClass} resize-y`} value={values.description}
                onChange={(e) => update('description', e.target.value)} />
            </FormField>
          </div>
        </div>

        <div className="flex flex-col gap-4 min-w-0">
          <span className="font-medium text-[#e5e5e5] text-sm">{t('admin/EventsAdminPage.Preview')}</span>
          <EventBanner event={preview} containerClassName="w-full" />
          <div className="flex justify-end gap-3 mt-auto pt-4">
            <button type="button" disabled={saving} onClick={onClose}
              className="bg-white/5 hover:bg-white/10 disabled:opacity-60 px-5 py-2 border border-white/15 rounded-lg text-[#e5e5e5] text-sm cursor-pointer">
              {t('admin/EventsAdminPage.Cancel')}
            </button>
            <button type="submit" disabled={saving || uploading}
              className="bg-[#3b82f6] hover:bg-[#2563eb] disabled:opacity-60 px-5 py-2 border-none rounded-lg font-medium text-white text-sm cursor-pointer">
              {saving ? t('admin/EventsAdminPage.Saving') : submitLabel ?? t('admin/EventsAdminPage.Save')}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
