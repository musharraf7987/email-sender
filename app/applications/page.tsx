'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Briefcase,
  Eye,
  LayoutList,
  Loader2,
  Mail,
  MailCheck,
  MessageSquareReply,
  RefreshCw,
  Search,
  Send,
  X,
} from 'lucide-react';
import { AppHeader } from '@/components/app-header';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  checkInboxReplies,
  deleteApplicationRecord,
  fetchApplicationStats,
  fetchApplicationsList,
  fetchSenderAccounts,
  updateApplicationRecord,
  type ApplicationRecord,
  type ApplicationStats,
  type SenderAccount,
} from '@/hooks/use-api';
import {
  APPLICATION_STATUSES,
  JOB_TYPES,
  PAGE_SIZE,
  PRIORITIES,
} from '@/lib/constants';
import { FOLLOW_UP_AFTER_DAYS } from '@/lib/follow-up';
import { daysUntilExpiry, formatDate } from '@/lib/format';
import type { PaginationMeta } from '@/types';

type Application = ApplicationRecord;
type Pagination = PaginationMeta;

const statusVariant = (
  status: string
): 'default' | 'secondary' | 'destructive' | 'outline' | 'success' | 'warning' | 'info' | 'muted' => {
  const map: Record<
    string,
    'default' | 'secondary' | 'destructive' | 'outline' | 'success' | 'warning' | 'info' | 'muted'
  > = {
    applied: 'info',
    replied: 'secondary',
    interview: 'warning',
    offer: 'success',
    rejected: 'destructive',
    expired: 'muted',
    withdrawn: 'outline',
    hired: 'success',
  };
  return map[status] || 'secondary';
};

const emptyForm = {
  companyName: '',
  jobType: 'React Developer',
  jobTitle: '',
  status: 'applied',
  recruiterName: '',
  recruiterPhone: '',
  location: '',
  workMode: '',
  salary: '',
  source: '',
  notes: '',
  priority: 'medium',
  tags: '',
  followUpDate: '',
  lastContactAt: '',
};

export default function ApplicationsPage() {
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sentFromFilter, setSentFromFilter] = useState('all');
  const [followUpOnly, setFollowUpOnly] = useState(false);
  const [senderAccounts, setSenderAccounts] = useState<SenderAccount[]>([]);
  const [stats, setStats] = useState<ApplicationStats | null>(null);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [editing, setEditing] = useState<Application | null>(null);
  const [deleting, setDeleting] = useState<Application | null>(null);
  const [deletingInProgress, setDeletingInProgress] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const [checkingReplies, setCheckingReplies] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const pollInFlightRef = useRef(false);

  const hasActiveFilters =
    statusFilter !== 'all' ||
    sentFromFilter !== 'all' ||
    followUpOnly ||
    search.trim().length > 0;
  const totalAll = Object.values(statusCounts).reduce((sum, count) => sum + count, 0);

  const loadStats = useCallback(async () => {
    try {
      const next = await fetchApplicationStats();
      setStats(next);
    } catch {
      // non-blocking
    }
  }, []);

  useEffect(() => {
    void fetchSenderAccounts()
      .then(setSenderAccounts)
      .catch(() => setSenderAccounts([]));
    void loadStats();
  }, [loadStats]);

  useEffect(() => {
    const timer = setTimeout(() => {
      const next = searchInput.trim();
      setSearch((prev) => {
        if (prev !== next) {
          setPage(1);
          return next;
        }
        return prev;
      });
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchApplications = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    try {
      const data = await fetchApplicationsList({
        status: statusFilter !== 'all' ? statusFilter : undefined,
        search: search || undefined,
        sentFrom: sentFromFilter !== 'all' ? sentFromFilter : undefined,
        followUpDue: followUpOnly || undefined,
        page,
        limit: PAGE_SIZE,
      });

      if (controller.signal.aborted) return;

      setApplications(data.applications);
      setPagination(data.pagination);
      if (data.statusCounts) setStatusCounts(data.statusCounts);
      void loadStats();
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setMessage({
        type: 'error',
        text: error instanceof Error ? error.message : 'Network error while loading applications',
      });
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, [search, statusFilter, sentFromFilter, followUpOnly, page, loadStats]);

  useEffect(() => {
    fetchApplications();
    return () => abortRef.current?.abort();
  }, [fetchApplications]);

  const checkReplies = useCallback(async (silent = false) => {
    if (silent) {
      if (pollInFlightRef.current) return;
    } else {
      // Show loader immediately on click (mobile + desktop)
      setCheckingReplies(true);
      setMessage(null);
      while (pollInFlightRef.current) {
        await new Promise((r) => setTimeout(r, 50));
      }
    }

    pollInFlightRef.current = true;

    try {
      const data = await checkInboxReplies();

      if (data.matched > 0) {
        setMessage({
          type: 'success',
          text: `${data.matched} reply(ies) found and marked as replied`,
        });
        await fetchApplications();
      } else if (!silent) {
        setMessage({ type: 'success', text: 'No new replies found in inbox' });
      }
    } catch (error) {
      if (!silent) {
        setMessage({
          type: 'error',
          text: error instanceof Error ? error.message : 'Failed to check replies',
        });
      }
    } finally {
      pollInFlightRef.current = false;
      if (!silent) {
        setCheckingReplies(false);
      }
    }
  }, [fetchApplications]);

  // Auto-poll inbox every 60s while tracker is open (+ once on mount)
  useEffect(() => {
    const POLL_MS = 60_000;

    void checkReplies(true);

    const interval = setInterval(() => {
      void checkReplies(true);
    }, POLL_MS);

    const onFocus = () => {
      void checkReplies(true);
    };
    window.addEventListener('focus', onFocus);

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [checkReplies]);

  const clearFilters = () => {
    setSearchInput('');
    setSearch('');
    setStatusFilter('all');
    setSentFromFilter('all');
    setFollowUpOnly(false);
    setPage(1);
  };

  const openEdit = (app: Application) => {
    setEditing(app);
    setForm({
      companyName: app.companyName || '',
      jobType: app.jobType,
      jobTitle: app.jobTitle || '',
      status: app.status,
      recruiterName: app.recruiterName || '',
      recruiterPhone: app.recruiterPhone || '',
      location: app.location || '',
      workMode: app.workMode || '',
      salary: app.salary || '',
      source: app.source || '',
      notes: app.notes || '',
      priority: app.priority || 'medium',
      tags: app.tags || '',
      followUpDate: app.followUpDate ? app.followUpDate.slice(0, 10) : '',
      lastContactAt: app.lastContactAt ? app.lastContactAt.slice(0, 10) : '',
    });
    setMessage(null);
  };

  const closeEdit = () => {
    setEditing(null);
    setForm(emptyForm);
  };

  const handleSave = async () => {
    if (!editing) return;

    setSaving(true);
    setMessage(null);

    try {
      await updateApplicationRecord(editing.id, {
        ...form,
        followUpDate: form.followUpDate || null,
        lastContactAt: form.lastContactAt || null,
      });

      setMessage({ type: 'success', text: 'Application updated' });
      closeEdit();
      fetchApplications();
    } catch (error) {
      setMessage({
        type: 'error',
        text: error instanceof Error ? error.message : 'Network error while saving',
      });
    } finally {
      setSaving(false);
    }
  };

  const closeDelete = () => {
    if (deletingInProgress) return;
    setDeleting(null);
  };

  const confirmDelete = async () => {
    if (!deleting) return;

    setDeletingInProgress(true);
    setMessage(null);

    try {
      await deleteApplicationRecord(deleting.id);
      setMessage({ type: 'success', text: 'Application deleted' });
      setDeleting(null);
      fetchApplications();
    } catch (error) {
      setMessage({
        type: 'error',
        text: error instanceof Error ? error.message : 'Network error while deleting',
      });
    } finally {
      setDeletingInProgress(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-800/50 via-background to-background">
      <AppHeader
        title="Application Tracker"
        subtitle="Track applications, replies & auto-expiry"
        icon={<LayoutList className="h-4 w-4 text-primary" />}
        hiddenNavHrefs={['/']}
        actions={
          <>
            <Button asChild variant="outline" size="sm" className="px-2.5 sm:px-3">
              <Link href="/">
                <Send className="h-4 w-4" />
                <span className="hidden sm:inline">Send Application</span>
              </Link>
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="gap-1.5 px-2.5 sm:px-3"
              onClick={() => void checkReplies(false)}
              disabled={checkingReplies}
              aria-busy={checkingReplies}
              aria-label={checkingReplies ? 'Checking replies' : 'Check Replies'}
            >
              {checkingReplies ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
              ) : (
                <MailCheck className="h-4 w-4 shrink-0" />
              )}
              <span className="text-xs sm:text-sm">
                {checkingReplies ? (
                  <>
                    <span className="sm:hidden">Checking</span>
                    <span className="hidden sm:inline">Checking...</span>
                  </>
                ) : (
                  <>
                    <span className="sm:hidden">Replies</span>
                    <span className="hidden sm:inline">Check Replies</span>
                  </>
                )}
              </span>
            </Button>
          </>
        }
      />

      <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-6 p-4 sm:p-6 lg:p-8">
        {message && (
          <Alert variant={message.type === 'success' ? 'success' : 'destructive'}>
            <AlertDescription>{message.text}</AlertDescription>
          </Alert>
        )}

        {stats && (
          <section className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              {[
                {
                  label: 'Sent',
                  value: stats.sent,
                  hint: `${stats.total} total apps`,
                  icon: Send,
                  valueClass: 'text-foreground',
                  iconWrap: 'bg-primary/15 text-primary',
                },
                {
                  label: 'Opened',
                  value: stats.opened,
                  hint: `${stats.openRate}% open rate`,
                  icon: Eye,
                  valueClass: 'text-emerald-400',
                  iconWrap: 'bg-emerald-500/15 text-emerald-400',
                },
                {
                  label: 'Replied',
                  value: stats.replied,
                  hint: `${stats.replyRate}% reply rate`,
                  icon: MessageSquareReply,
                  valueClass: 'text-sky-400',
                  iconWrap: 'bg-sky-500/15 text-sky-400',
                },
                {
                  label: 'Interviews',
                  value: stats.interview,
                  hint: 'Marked as interview',
                  icon: Briefcase,
                  valueClass: 'text-violet-300',
                  iconWrap: 'bg-violet-500/15 text-violet-300',
                },
              ].map((item) => (
                <Card key={item.label} className="border-border/50 bg-gradient-to-b from-card/80 to-card/40">
                  <CardContent className="flex items-start gap-3 p-4">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${item.iconWrap}`}
                    >
                      <item.icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        {item.label}
                      </p>
                      <p className={`mt-0.5 text-2xl font-semibold tabular-nums ${item.valueClass}`}>
                        {item.value}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">{item.hint}</p>
                    </div>
                  </CardContent>
                </Card>
              ))}

              <Card
                role="button"
                tabIndex={0}
                className={`border-border/50 transition-all ${
                  followUpOnly
                    ? 'bg-amber-500/10 ring-1 ring-amber-400/50'
                    : 'bg-gradient-to-b from-card/80 to-card/40 hover:border-amber-400/30 hover:bg-amber-500/5'
                }`}
                onClick={() => {
                  setFollowUpOnly((prev) => !prev);
                  setStatusFilter('all');
                  setPage(1);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    setFollowUpOnly((prev) => !prev);
                    setStatusFilter('all');
                    setPage(1);
                  }
                }}
              >
                <CardContent className="flex items-start gap-3 p-4">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-300">
                    <RefreshCw className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Follow-up due
                    </p>
                    <p className="mt-0.5 text-2xl font-semibold tabular-nums text-amber-300">
                      {stats.followUpDue}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      No reply after {FOLLOW_UP_AFTER_DAYS}d · click to filter
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>

            {stats.bySender.length > 0 && (
              <Card className="overflow-hidden border-border/50 bg-gradient-to-br from-card/70 via-card/50 to-background/40">
                <CardHeader className="border-b border-border/40 pb-3">
                  <CardTitle className="text-base">Per sender account</CardTitle>
                  <CardDescription>
                    Response performance by the Gmail account used to send
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
                  {stats.bySender.map((row) => {
                    const openPct =
                      row.sent > 0 ? Math.round((row.opened / row.sent) * 1000) / 10 : 0;
                    const replyPct =
                      row.sent > 0 ? Math.round((row.replied / row.sent) * 1000) / 10 : 0;
                    return (
                      <button
                        key={row.sentFrom}
                        type="button"
                        className={`rounded-xl border px-3.5 py-3 text-left transition-colors ${
                          sentFromFilter === row.sentFrom
                            ? 'border-primary/50 bg-primary/10'
                            : 'border-border/50 bg-background/35 hover:border-border hover:bg-muted/20'
                        }`}
                        onClick={() => {
                          setSentFromFilter((prev) =>
                            prev === row.sentFrom ? 'all' : row.sentFrom
                          );
                          setPage(1);
                        }}
                      >
                        <div className="flex items-center gap-2">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                            <Mail className="h-3.5 w-3.5" />
                          </div>
                          <p className="min-w-0 truncate text-sm font-medium">{row.sentFrom}</p>
                        </div>
                        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                          <div className="rounded-lg bg-muted/30 px-1.5 py-1.5">
                            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                              Sent
                            </p>
                            <p className="text-sm font-semibold tabular-nums">{row.sent}</p>
                          </div>
                          <div className="rounded-lg bg-emerald-500/10 px-1.5 py-1.5">
                            <p className="text-[10px] uppercase tracking-wide text-emerald-400/80">
                              Open
                            </p>
                            <p className="text-sm font-semibold tabular-nums text-emerald-400">
                              {row.opened}
                            </p>
                            <p className="text-[10px] text-muted-foreground">{openPct}%</p>
                          </div>
                          <div className="rounded-lg bg-sky-500/10 px-1.5 py-1.5">
                            <p className="text-[10px] uppercase tracking-wide text-sky-400/80">
                              Reply
                            </p>
                            <p className="text-sm font-semibold tabular-nums text-sky-400">
                              {row.replied}
                            </p>
                            <p className="text-[10px] text-muted-foreground">{replyPct}%</p>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </CardContent>
              </Card>
            )}
          </section>
        )}

        {/* Main table card — fills remaining height */}
        <Card className="flex min-h-0 flex-1 flex-col overflow-hidden border-border/50 shadow-sm shadow-black/20">
          <CardHeader className="space-y-4 border-b border-border/40 bg-muted/10 pb-4">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <CardTitle className="text-lg">Applications</CardTitle>
                <CardDescription>
                  Auto-expire after 15 days · replies detected from inbox
                  {followUpOnly ? ` · follow-up due (${FOLLOW_UP_AFTER_DAYS}+ days)` : ''}
                </CardDescription>
              </div>
              {hasActiveFilters && (
                <Button variant="outline" size="sm" onClick={clearFilters} className="w-fit">
                  <X className="h-4 w-4" />
                  Clear filters
                </Button>
              )}
            </div>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
              <div className="relative min-w-0 flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  className="border-border/50 bg-background/50 pl-9"
                  placeholder="Search email, company, domain..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <Select
                  value={statusFilter}
                  onValueChange={(value) => {
                    setStatusFilter(value);
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="w-full border-border/50 bg-background/50 sm:w-[190px]">
                    <SelectValue placeholder="All statuses" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All statuses ({totalAll})</SelectItem>
                    {APPLICATION_STATUSES.map((status) => (
                      <SelectItem key={status} value={status} className="capitalize">
                        {status} ({statusCounts[status] || 0})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  value={sentFromFilter}
                  onValueChange={(value) => {
                    setSentFromFilter(value);
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="w-full border-border/50 bg-background/50 sm:w-[230px]">
                    <SelectValue placeholder="All sender emails" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All sender emails</SelectItem>
                    {senderAccounts.map((account) => (
                      <SelectItem key={account.user} value={account.user}>
                        {account.user}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardHeader>

          <CardContent className="flex min-h-0 flex-1 flex-col p-0">
            {loading ? (
              <div className="flex flex-1 items-center justify-center gap-2 p-16 text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin" />
                Loading applications...
              </div>
            ) : applications.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 p-16 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-muted/40">
                  <LayoutList className="h-6 w-6 text-muted-foreground" />
                </div>
                <p className="max-w-sm text-sm text-muted-foreground">
                  {hasActiveFilters
                    ? statusFilter === 'replied' && (statusCounts.replied || 0) === 0
                      ? 'No applications are marked as replied yet. Try another status filter.'
                      : 'No applications match your filters.'
                    : 'No applications yet. Send your first one from the home page.'}
                </p>
                {hasActiveFilters && (
                  <Button variant="outline" size="sm" onClick={clearFilters}>
                    Clear filters
                  </Button>
                )}
              </div>
            ) : (
              <>
                {/* Mobile cards */}
                <div className="space-y-3 p-4 md:hidden">
                  {applications.map((app) => {
                    const daysLeft = daysUntilExpiry(app.expiresAt);
                    return (
                      <div
                        key={app.id}
                        className="space-y-3 rounded-xl border border-border/50 bg-gradient-to-b from-card to-card/60 p-4 shadow-sm shadow-black/10"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate font-medium">{app.companyName || '—'}</div>
                            <div className="truncate text-xs text-muted-foreground">{app.domain}</div>
                          </div>
                          <Badge variant={statusVariant(app.status)} className="shrink-0 capitalize">
                            {app.status}
                          </Badge>
                        </div>
                        <div className="space-y-1.5 text-sm">
                          <div className="break-all text-muted-foreground">{app.email}</div>
                          <div className="font-medium">{app.jobType}</div>
                          <div className="rounded-lg bg-muted/25 px-2.5 py-1.5 text-xs text-muted-foreground">
                            From:{' '}
                            <span className="break-all text-foreground">
                              {app.sentFrom ||
                                (app.emailSent ? '—' : app.sendError ? 'Failed' : 'Queued…')}
                            </span>
                          </div>
                          <div className="text-xs">
                            {app.openedAt ? (
                              <span className="inline-flex items-center gap-1 text-emerald-400">
                                <Eye className="h-3 w-3" />
                                Opened {formatDate(app.openedAt)}
                                {app.openCount > 1 ? ` · ${app.openCount}×` : ''}
                              </span>
                            ) : (
                              <span className="text-muted-foreground">Not opened yet</span>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                            <span>Applied {formatDate(app.appliedAt)}</span>
                            <span>
                              Expires {formatDate(app.expiresAt)}
                              {app.status === 'applied' && daysLeft >= 0 ? ` · ${daysLeft}d left` : ''}
                            </span>
                          </div>
                          {!app.emailSent && app.sendError && (
                            <div className="text-xs text-destructive">Send failed</div>
                          )}
                        </div>
                        <div className="flex gap-2 pt-1">
                          <Button size="sm" variant="outline" className="flex-1" onClick={() => openEdit(app)}>
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            className="flex-1"
                            onClick={() => setDeleting(app)}
                          >
                            Delete
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop table */}
                <div className="hidden min-h-0 flex-1 overflow-auto md:block">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 z-[1] border-b border-border/50 bg-muted/70 backdrop-blur-md">
                      <tr className="text-left">
                        <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          Company
                        </th>
                        <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          Email
                        </th>
                        <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          Sent from
                        </th>
                        <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          Job
                        </th>
                        <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          Opened
                        </th>
                        <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          Status
                        </th>
                        <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          Applied
                        </th>
                        <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          Expires
                        </th>
                        <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {applications.map((app) => {
                        const daysLeft = daysUntilExpiry(app.expiresAt);
                        return (
                          <tr
                            key={app.id}
                            className="border-b border-border/40 last:border-0 hover:bg-muted/15"
                          >
                            <td className="px-4 py-3.5 align-top">
                              <div className="font-medium">{app.companyName || '—'}</div>
                              <div className="text-xs text-muted-foreground">{app.domain}</div>
                            </td>
                            <td className="max-w-[200px] truncate px-4 py-3.5 align-top text-muted-foreground">
                              {app.email}
                            </td>
                            <td className="max-w-[180px] truncate px-4 py-3.5 align-top text-xs text-muted-foreground">
                              {app.sentFrom ||
                                (app.emailSent ? '—' : app.sendError ? 'Failed' : 'Queued…')}
                            </td>
                            <td className="px-4 py-3.5 align-top">{app.jobType}</td>
                            <td className="px-4 py-3.5 align-top text-xs">
                              {app.openedAt ? (
                                <div>
                                  <div className="inline-flex items-center gap-1 font-medium text-emerald-400">
                                    <Eye className="h-3 w-3" />
                                    Opened
                                  </div>
                                  <div className="text-muted-foreground">{formatDate(app.openedAt)}</div>
                                  {app.openCount > 1 && (
                                    <div className="text-muted-foreground">{app.openCount}× opens</div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </td>
                            <td className="px-4 py-3.5 align-top">
                              <Badge variant={statusVariant(app.status)} className="capitalize">
                                {app.status}
                              </Badge>
                              {!app.emailSent && app.sendError && (
                                <div className="mt-1 text-xs text-destructive">Send failed</div>
                              )}
                            </td>
                            <td className="px-4 py-3.5 align-top text-muted-foreground">
                              {formatDate(app.appliedAt)}
                            </td>
                            <td className="px-4 py-3.5 align-top text-muted-foreground">
                              {formatDate(app.expiresAt)}
                              {app.status === 'applied' && daysLeft >= 0 && (
                                <div className="text-xs">{daysLeft}d left</div>
                              )}
                            </td>
                            <td className="px-4 py-3.5 align-top">
                              <div className="flex gap-2">
                                <Button size="sm" variant="outline" onClick={() => openEdit(app)}>
                                  Edit
                                </Button>
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  onClick={() => setDeleting(app)}
                                >
                                  Delete
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {pagination && pagination.total > 0 && (
                  <div className="flex flex-col gap-3 border-t bg-muted/20 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <span className="text-sm text-muted-foreground">
                      Showing {(pagination.page - 1) * pagination.limit + 1}–
                      {Math.min(pagination.page * pagination.limit, pagination.total)} of{' '}
                      {pagination.total}
                    </span>
                    <div className="flex items-center justify-between gap-2 sm:justify-end">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setPage((p) => p - 1)}
                        disabled={!pagination.hasPrevPage}
                      >
                        ← Prev
                      </Button>
                      <span className="min-w-[100px] text-center text-sm text-muted-foreground">
                        Page {pagination.page} of {pagination.totalPages}
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setPage((p) => p + 1)}
                        disabled={!pagination.hasNextPage}
                      >
                        Next →
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </main>

      <Dialog open={!!editing} onOpenChange={(open) => !open && closeEdit()}>
        <DialogContent className="max-h-[90vh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Application</DialogTitle>
            <DialogDescription>
              {editing?.email} · applied {formatDate(editing?.appliedAt || null)}
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Company Name</Label>
              <Input
                value={form.companyName}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label>Job Type</Label>
              <Select
                value={form.jobType}
                onValueChange={(value) => setForm({ ...form, jobType: value })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {JOB_TYPES.map((type) => (
                    <SelectItem key={type} value={type}>
                      {type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Job Title</Label>
              <Input
                value={form.jobTitle}
                onChange={(e) => setForm({ ...form, jobTitle: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label>Status</Label>
              <Select
                value={form.status}
                onValueChange={(value) => setForm({ ...form, status: value })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {APPLICATION_STATUSES.map((status) => (
                    <SelectItem key={status} value={status}>
                      {status}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Recruiter Name</Label>
              <Input
                value={form.recruiterName}
                onChange={(e) => setForm({ ...form, recruiterName: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label>Recruiter Phone</Label>
              <Input
                type="tel"
                value={form.recruiterPhone}
                onChange={(e) => setForm({ ...form, recruiterPhone: e.target.value })}
                placeholder="+91 XXXXX XXXXX"
              />
            </div>

            <div className="space-y-2">
              <Label>Location</Label>
              <Input
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label>Work Mode</Label>
              <Input
                placeholder="Remote / Hybrid / Onsite"
                value={form.workMode}
                onChange={(e) => setForm({ ...form, workMode: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label>Salary</Label>
              <Input
                value={form.salary}
                onChange={(e) => setForm({ ...form, salary: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label>Source</Label>
              <Input
                placeholder="LinkedIn, Naukri, referral..."
                value={form.source}
                onChange={(e) => setForm({ ...form, source: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label>Priority</Label>
              <Select
                value={form.priority}
                onValueChange={(value) => setForm({ ...form, priority: value })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRIORITIES.map((priority) => (
                    <SelectItem key={priority} value={priority}>
                      {priority}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Tags</Label>
              <Input
                placeholder="startup, remote, dream-company"
                value={form.tags}
                onChange={(e) => setForm({ ...form, tags: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label>Follow-up Date</Label>
              <Input
                type="date"
                value={form.followUpDate}
                onChange={(e) => setForm({ ...form, followUpDate: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label>Last Contact</Label>
              <Input
                type="date"
                value={form.lastContactAt}
                onChange={(e) => setForm({ ...form, lastContactAt: e.target.value })}
              />
            </div>

            <div className="space-y-2 sm:col-span-2">
              <Label>Notes</Label>
              <Textarea
                rows={4}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={closeEdit} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? (
                <>
                  <Loader2 className="animate-spin" />
                  Saving...
                </>
              ) : (
                'Save Changes'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleting} onOpenChange={(open) => !open && closeDelete()}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete application?</DialogTitle>
            <DialogDescription>
              This will permanently remove{' '}
              <span className="font-medium text-foreground">{deleting?.email}</span>
              {deleting?.companyName ? ` (${deleting.companyName})` : ''} from your tracker.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={closeDelete} disabled={deletingInProgress}>
              Discard
            </Button>
            <Button variant="destructive" onClick={confirmDelete} disabled={deletingInProgress}>
              {deletingInProgress ? (
                <>
                  <Loader2 className="animate-spin" />
                  Deleting...
                </>
              ) : (
                'Delete'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
