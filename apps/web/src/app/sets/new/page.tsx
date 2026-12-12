'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import type { CreateSetRequestBody } from '@coin-collector/shared';
import { RequireAuth } from '@/components/auth/require-auth';
import { ChecklistPicker } from '@/components/set-new/checklist-picker';
import type { PickedChecklist } from '@/components/set-new/checklist-preview';
import { PublicSetPicker, type PickedPublicSet } from '@/components/set-new/public-set-picker';
import { HEADING_FONT, type SourceDetail } from '@/components/set-new/set-new-shared';
import { SetNewStep1 } from '@/components/set-new/set-new-step-1';
import { SetNewStep2 } from '@/components/set-new/set-new-step-2';
import { SetNewStepper } from '@/components/set-new/set-new-stepper';
import { useCanonicalSet } from '@/lib/hooks/use-canonical-sets';
import { useChecklistList } from '@/lib/hooks/use-checklist-list';
import { usePublicSet } from '@/lib/hooks/use-public-sets';
import { usePublicSetsList } from '@/lib/hooks/use-public-sets-list';
import { useCreateSet } from '@/lib/hooks/use-user-sets';
import { buildCoinPreview, formatYearRange, summarizeSourceCoins } from '@/lib/new-set-preview';
import { readEntry, type EntryParams, type Step, type StartOption } from '@/lib/new-set-entry';
import { fill } from '@/lib/fill-template';
import { track } from '@/lib/analytics';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { resolveLocalizedText } from '@/lib/i18n/translate-field';

function NewSetForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t, locale } = useTranslation();

  // The entry URL is read once: it decides the starting step and where Cancel goes.
  const [entry] = useState<EntryParams>(() => readEntry(searchParams));
  const entryHasId = entry.cloneFrom !== null && entry.cloneFromId !== '';
  const entryOption: StartOption = entry.cloneFrom === 'user' ? 'public' : 'canonical';

  const [step, setStep] = useState<Step>(entryHasId ? 2 : 1);
  const [option, setOption] = useState<StartOption>(entryOption);
  // Two separate picks: clicking a collector's set keeps the checklist pick, and neither id is
  // ever sent to the other kind's detail endpoint.
  const [pickedChecklistId, setPickedChecklistId] = useState<string | null>(
    entryHasId && entry.cloneFrom === 'canonical' ? entry.cloneFromId : null,
  );
  // The clicked row, since its set may not be on the loaded page. The name is '' after a clone link.
  const [publicSource, setPublicSource] = useState<PickedPublicSet | null>(
    entryHasId && entry.cloneFrom === 'user'
      ? { id: entry.cloneFromId, name: '', coinCount: null }
      : null,
  );
  const [name, setName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [prefilledKey, setPrefilledKey] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(entry.cloneFrom !== null && !entryHasId);
  const [entryFailed, setEntryFailed] = useState(entry.cloneFrom !== null && !entryHasId);
  const [error, setError] = useState<string | null>(null);

  // The lists' state lives here so that it survives option switches and step 2.
  const checklists = useChecklistList();
  const publicSets = usePublicSetsList();

  const activeSourceId =
    option === 'canonical'
      ? (pickedChecklistId ?? '')
      : option === 'public'
        ? (publicSource?.id ?? '')
        : '';

  // One request and cache entry for the step 1 preview and for step 2.
  const canonicalDetailQuery = useCanonicalSet(option === 'canonical' ? activeSourceId : '');
  // Collector sets have no preview, so nothing is requested before step 2.
  const publicDetailQuery = usePublicSet(option === 'public' && step === 2 ? activeSourceId : '');
  const createSet = useCreateSet();

  const canonicalSummary =
    option === 'canonical' && activeSourceId
      ? checklists.all.find((set) => set.id === activeSourceId)
      : undefined;

  const detailQuery =
    option === 'canonical'
      ? canonicalDetailQuery
      : option === 'public'
        ? publicDetailQuery
        : undefined;
  let detail: SourceDetail | undefined;
  if (option === 'canonical' && canonicalDetailQuery.data) {
    const data = canonicalDetailQuery.data;
    detail = { name: data.name, description: data.description, coins: data.coins };
  } else if (option === 'public' && publicDetailQuery.data) {
    const data = publicDetailQuery.data;
    detail = { name: data.name, description: null, coins: data.coins };
  }
  const detailLoading = Boolean(detailQuery?.isLoading);
  const detailError = Boolean(detailQuery?.isError);

  // Not found: the detail request for the picked source failed (404 for an unknown id,
  // 400 for a malformed one). Adjusted during render rather than in an effect, so step 2
  // never commits with a broken source.
  const sourceFailed = step === 2 && option !== 'blank' && activeSourceId !== '' && detailError;
  if (sourceFailed) {
    if (activeSourceId === entry.cloneFromId) setEntryFailed(true);
    setStep(1);
    if (option === 'canonical') setPickedChecklistId(null);
    else setPublicSource(null);
    setNotFound(true);
  }

  const rawSourceName =
    option === 'canonical'
      ? (canonicalSummary ?? detail)?.name
      : option === 'public'
        ? (detail?.name ?? publicSource?.name)
        : undefined;
  const sourceName = rawSourceName ? resolveLocalizedText(rawSourceName, locale) : '';

  // Pre-fill the name as soon as the source's name is known (from the list, the clicked row or the
  // detail), and again when the detail brings a different name, unless the user has typed.
  const sourceKey = `${option}:${activeSourceId}:${sourceName}`;
  if (
    !sourceFailed &&
    step === 2 &&
    option !== 'blank' &&
    activeSourceId !== '' &&
    !nameTouched &&
    sourceName !== '' &&
    prefilledKey !== sourceKey
  ) {
    setPrefilledKey(sourceKey);
    setName(sourceName);
  }

  function selectOption(next: StartOption) {
    setOption(next);
  }

  /** Previews the checklist: stays on step 1. */
  function pickChecklist(id: string) {
    setPickedChecklistId(id);
    setNotFound(false);
  }

  function pickPublicSet(source: PickedPublicSet) {
    setPublicSource(source);
    setNotFound(false);
    setStep(2);
  }

  function continueBlank() {
    setNotFound(false);
    setStep(2);
    if (!nameTouched) {
      setName('');
      setPrefilledKey(null);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (name === '') return;

    const body: CreateSetRequestBody =
      option === 'blank'
        ? { name }
        : {
            name,
            cloneFrom: { type: option === 'canonical' ? 'canonical' : 'user', id: activeSourceId },
          };

    const submittedOption = option;
    const listCoinCount =
      submittedOption === 'canonical' ? canonicalSummary?.coinCount : publicSource?.coinCount;
    const sourceCoinCount =
      submittedOption === 'blank' ? 0 : detail ? detail.coins.length : (listCoinCount ?? 0);

    createSet.mutate(body, {
      onSuccess: (set) => {
        if (submittedOption === 'blank') {
          track('set_created', { method: 'blank', coin_count: 0 });
        } else {
          track('set_cloned', {
            source: submittedOption === 'canonical' ? 'canonical' : 'public',
            coin_count: sourceCoinCount,
          });
        }
        router.push(`/sets/${set.id}`);
      },
      onError: (err: unknown) => {
        setError(err instanceof Error && err.message ? err.message : t('setNew.defaultError'));
      },
    });
  }

  const cancelHref =
    entry.cloneFrom === null || entryFailed
      ? '/dashboard'
      : entry.cloneFrom === 'canonical'
        ? `/sets/canonical/${encodeURIComponent(entry.cloneFromId)}`
        : `/sets/public/${encodeURIComponent(entry.cloneFromId)}`;

  // A collector's set shows no count until its detail answers.
  const coinCount = detail ? detail.coins.length : canonicalSummary?.coinCount;
  const submitLabel = createSet.isPending
    ? t('setNew.submitting')
    : option === 'blank' || typeof coinCount !== 'number'
      ? t('setNew.submit')
      : fill(t('setNew.submitWithCount'), { count: coinCount });

  const coinSummary = detail ? summarizeSourceCoins(detail.coins) : null;
  const yearRange = coinSummary ? formatYearRange(coinSummary.minYear, coinSummary.maxYear) : '';
  const preview = detail ? buildCoinPreview(detail.coins) : null;
  const sourceDescription =
    option === 'canonical'
      ? canonicalSummary
        ? canonicalSummary.description
        : (detail?.description ?? null)
      : option === 'public'
        ? t('setNew.publicSourceDescription')
        : t('setNew.blankSourceDescription');

  const pickedDescription = (canonicalSummary ?? canonicalDetailQuery.data)?.description;
  const pickedChecklist: PickedChecklist | null =
    option === 'canonical' && activeSourceId
      ? {
          id: activeSourceId,
          name: sourceName,
          description: pickedDescription ? resolveLocalizedText(pickedDescription, locale) : null,
          coinCount: canonicalSummary?.coinCount ?? canonicalDetailQuery.data?.coins.length ?? null,
        }
      : null;

  return (
    <main
      data-testid="set-new-page"
      className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col gap-6 px-[clamp(20px,5vw,40px)] py-7"
    >
      <div className="flex flex-col gap-2">
        <p data-testid="set-new-breadcrumb" className="text-[13px] text-neutral-700">
          <Link href="/dashboard" className="hover:text-accent-700 hover:underline">
            {t('setNew.breadcrumbMySets')}
          </Link>{' '}
          / {t('setNew.title')}
        </p>
        <h1 className={`${HEADING_FONT} text-[40px] font-semibold leading-[1.1]`}>
          {t('setNew.title')}
        </h1>
      </div>

      <SetNewStepper step={step} onStepOneClick={() => setStep(1)} />

      {step === 1 ? (
        <SetNewStep1
          notFound={notFound}
          option={option}
          onSelectOption={selectOption}
          checklistPicker={
            <ChecklistPicker
              list={checklists}
              picked={pickedChecklist}
              detail={canonicalDetailQuery.data}
              previewFailed={canonicalDetailQuery.isError && !canonicalDetailQuery.data}
              onPick={pickChecklist}
              onRetryPreview={() => void canonicalDetailQuery.refetch()}
              onUse={() => setStep(2)}
            />
          }
          publicSetPicker={<PublicSetPicker list={publicSets} onPick={pickPublicSet} />}
          onContinueBlank={continueBlank}
        />
      ) : (
        <SetNewStep2
          option={option}
          onChangeSource={() => setStep(1)}
          sourceName={sourceName}
          sourceDescription={sourceDescription}
          coinSummary={coinSummary}
          yearRange={yearRange}
          detail={detail}
          detailLoading={detailLoading}
          preview={preview}
          onSubmit={handleSubmit}
          name={name}
          onNameChange={(value) => {
            setNameTouched(true);
            setName(value);
          }}
          error={error}
          isPending={createSet.isPending}
          submitLabel={submitLabel}
          cancelHref={cancelHref}
        />
      )}
    </main>
  );
}

export default function NewSetPage() {
  return (
    <RequireAuth>
      <NewSetForm />
    </RequireAuth>
  );
}
