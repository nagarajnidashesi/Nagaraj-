import React, { useState } from 'react';
import {
  Bus,
  MapPin,
  Plus,
  Radio,
  Navigation,
  X,
  Database,
  Users,
} from 'lucide-react';
import { Student, TransportRoute, TransportVehicle } from '../types';
import {
  assignStudentTransportRoute,
  logTransportCheckpoint,
  saveTransportRoute,
  saveTransportVehicle,
} from '../lib/erpService';
import { getActiveTenantSchoolId } from '../lib/firestoreService';
import { seedActiveTenantDemoData } from '../lib/multiSchoolSeed';
import { useToast } from '../context/ToastContext';

interface TransportViewProps {
  vehicles: TransportVehicle[];
  routes: TransportRoute[];
  students: Student[];
  canManage: boolean;
  actor?: { uid: string; name: string; role: string };
}

export function TransportView({
  vehicles,
  routes,
  students,
  canManage,
  actor,
}: TransportViewProps) {
  const { showToast } = useToast();
  const [vehicleModal, setVehicleModal] = useState(false);
  const [routeModal, setRouteModal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);
  const [assigningRouteId, setAssigningRouteId] = useState<string | null>(null);

  // Vehicle form
  const [busNumber, setBusNumber] = useState('');
  const [registrationNo, setRegistrationNo] = useState('');
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [capacity, setCapacity] = useState('40');

  // Route form
  const [routeName, setRouteName] = useState('');
  const [vehicleId, setVehicleId] = useState(vehicles[0]?.id || '');
  const [stopsInput, setStopsInput] = useState('Anaji Cross, Mayakonda Circle, RMSA Gate');
  const [morningPickupTime, setMorningPickupTime] = useState('08:05');
  const [eveningDropTime, setEveningDropTime] = useState('16:40');
  const [monthlyFee, setMonthlyFee] = useState('450');

  const activeVehicleId = vehicles.some((v) => v.id === vehicleId)
    ? vehicleId
    : vehicles[0]?.id || '';

  const totalCapacity = vehicles.reduce((sum, v) => sum + (v.capacity || 0), 0);
  const totalOccupied = vehicles.reduce((sum, v) => sum + (v.occupiedSeats || 0), 0);
  const linkedStudentCount = students.filter((s) => Boolean(s.transportRouteId)).length;

  const handleLoadDemo = async () => {
    if (!actor) return;
    setSeedingDemo(true);
    try {
      const ops = await seedActiveTenantDemoData(getActiveTenantSchoolId(), actor.uid, actor.name);
      showToast(
        'Transport Demo Loaded',
        ops > 0 ? `Synced ${ops} demo fleet & campus records.` : 'Demo transport routes already present.',
        'success'
      );
    } catch (err) {
      showToast('Demo Load Failed', err instanceof Error ? err.message : 'Unable to seed transport data.', 'error');
    } finally {
      setSeedingDemo(false);
    }
  };

  const handleSaveVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await saveTransportVehicle({
        busNumber,
        registrationNo,
        driverName,
        driverPhone,
        capacity: Number(capacity) || 40,
        occupiedSeats: 0,
        gpsTrackerNote: 'Checkpoint mode active (live GPS requires hardware webhook)',
        status: 'active',
      });
      showToast('Vehicle Registered', `${busNumber} added to fleet.`, 'success');
      setVehicleModal(false);
      setBusNumber('');
      setRegistrationNo('');
      setDriverName('');
      setDriverPhone('');
    } catch (err) {
      showToast('Error', err instanceof Error ? err.message : 'Unable to save vehicle.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    const veh = vehicles.find((v) => v.id === activeVehicleId) || vehicles[0];
    if (!veh) {
      showToast('Register Bus First', 'Add a transport vehicle before creating a route.', 'error');
      return;
    }
    setBusy(true);
    try {
      const stops = stopsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await saveTransportRoute({
        routeName,
        vehicleId: veh.id,
        busNumber: veh.busNumber,
        stops: stops.length > 0 ? stops : ['Main Campus Gate'],
        morningPickupTime,
        eveningDropTime,
        monthlyFee: Number(monthlyFee) || 450,
        lastCheckpoint: stops[0] || 'Depot',
        lastCheckpointAt: new Date().toISOString(),
      });
      showToast('Route Saved', `${routeName} assigned to ${veh.busNumber}.`, 'success');
      setRouteModal(false);
      setRouteName('');
    } catch (err) {
      showToast('Error', err instanceof Error ? err.message : 'Unable to save route.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckpoint = async (route: TransportRoute, stopName: string) => {
    try {
      await logTransportCheckpoint(route, stopName);
      showToast('Checkpoint Logged', `${route.busNumber} reached ${stopName}.`, 'info');
    } catch (err) {
      showToast('Error', err instanceof Error ? err.message : 'Unable to update checkpoint.', 'error');
    }
  };

  const handleAssignStudent = async (route: TransportRoute, studentId: string) => {
    if (!studentId) return;
    setAssigningRouteId(route.id);
    try {
      await assignStudentTransportRoute(studentId, route.id);
      const st = students.find((s) => s.id === studentId);
      showToast(
        'Student Assigned',
        `${st?.fullName || 'Student'} linked to ${route.routeName}.`,
        'success'
      );
    } catch (err) {
      showToast(
        'Assignment Failed',
        err instanceof Error ? err.message : 'Unable to assign student to route.',
        'error'
      );
    } finally {
      setAssigningRouteId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-amber-300/60 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-950/20 p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200">
        <div className="flex items-center gap-2.5">
          <Radio className="w-4 h-4 text-amber-500 shrink-0" />
          <span>
            Route stop checkpoints are logged live by transport staff. Automated satellite GPS telemetry requires physical vehicle GPS tracker hardware webhooks.
          </span>
        </div>
        {canManage && (
          <div className="flex flex-wrap items-center gap-2">
            {actor && (
              <button
                type="button"
                disabled={seedingDemo}
                onClick={handleLoadDemo}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 font-semibold hover:bg-indigo-500/20 disabled:opacity-50"
              >
                <Database className="w-3.5 h-3.5" />
                {seedingDemo ? 'Loading...' : 'Load Demo Fleet'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setVehicleModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 text-white font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> Add Bus
            </button>
            <button
              type="button"
              onClick={() => setRouteModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-600 text-white font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> Add Route
            </button>
          </div>
        )}
      </div>

      {/* Summary KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-500">Fleet Vehicles</p>
          <p className="font-mono text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {vehicles.length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-500">Active Routes</p>
          <p className="font-mono text-2xl font-bold text-indigo-600 dark:text-indigo-400 mt-1 tabular-nums">
            {routes.length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-500">Seat Occupancy</p>
          <p className="font-mono text-2xl font-bold text-teal-600 dark:text-teal-400 mt-1 tabular-nums">
            {totalOccupied} / {totalCapacity}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-500">Linked Students</p>
          <p className="font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {linkedStudentCount}
          </p>
        </div>
      </div>

      {vehicles.length === 0 && routes.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 bg-white/70 dark:bg-[#131829]/80 p-8 text-center space-y-3">
          <Bus className="w-8 h-8 text-indigo-500 mx-auto" />
          <div className="space-y-1">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              No Transport Fleet or Routes Loaded
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Seed demo school buses and village feeder routes for this campus or register a new bus above.
            </p>
          </div>
          {canManage && actor && (
            <button
              type="button"
              disabled={seedingDemo}
              onClick={handleLoadDemo}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
            >
              <Database className="w-3.5 h-3.5" />
              {seedingDemo ? 'Loading Fleet...' : 'Load Demo Fleet & Routes'}
            </button>
          )}
        </div>
      )}

      {/* Fleet Vehicles */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {vehicles.map((v) => (
          <div
            key={v.id}
            className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-500/15 text-indigo-400 flex items-center justify-center">
                  <Bus className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-mono font-bold text-sm">{v.busNumber}</h3>
                    {v.isDemo && (
                      <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-400 font-mono text-[10px] font-semibold">
                        DEMO
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400">{v.registrationNo}</p>
                </div>
              </div>
              <span className="text-[11px] font-semibold text-emerald-500 capitalize">{v.status}</span>
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
              <p>Driver: <strong>{v.driverName}</strong> · {v.driverPhone}</p>
              <p className="font-mono tabular-nums">Occupancy: {v.occupiedSeats} / {v.capacity} seats</p>
            </div>
          </div>
        ))}
      </div>

      {/* Routes & Checkpoints */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {routes.map((r) => {
          const linkedStudents = students.filter((s) => s.transportRouteId === r.id);
          const unlinkedCandidates = students.filter((s) => s.transportRouteId !== r.id);
          return (
            <div
              key={r.id}
              className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="font-mono text-[11px] text-indigo-400">
                      {r.busNumber} · Pickup {r.morningPickupTime} · Drop {r.eveningDropTime}
                    </p>
                    {r.isDemo && (
                      <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-400 font-mono text-[10px] font-semibold">
                        DEMO
                      </span>
                    )}
                  </div>
                  <h3 className="font-display text-base font-bold mt-0.5">{r.routeName}</h3>
                </div>
                <span className="font-mono text-xs font-semibold text-teal-400 tabular-nums">
                  ₹{r.monthlyFee}/mo
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {r.stops.map((stop) => {
                  const isCurrent = r.lastCheckpoint === stop;
                  return (
                    <button
                      key={stop}
                      type="button"
                      disabled={!canManage}
                      onClick={() => handleCheckpoint(r, stop)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs transition-colors ${
                        isCurrent
                          ? 'bg-teal-500/20 text-teal-400 border border-teal-500/40 font-semibold'
                          : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 hover:bg-indigo-500/15'
                      }`}
                    >
                      <MapPin className="w-3 h-3" />
                      {stop}
                    </button>
                  );
                })}
              </div>

              {/* Linked Students & Quick Assignment */}
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-white/10">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <Navigation className="w-3.5 h-3.5 text-teal-400" />
                    Last stop: <strong className="text-slate-700 dark:text-slate-200">{r.lastCheckpoint || 'Pending'}</strong>
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                    <Users className="w-3.5 h-3.5 text-indigo-400" />
                    {linkedStudents.length} linked students
                  </span>
                </div>

                {linkedStudents.length > 0 && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    Riders:{' '}
                    {linkedStudents
                      .slice(0, 5)
                      .map((s) => `${s.fullName} (${s.className})`)
                      .join(', ')}
                    {linkedStudents.length > 5 ? ` +${linkedStudents.length - 5} more` : ''}
                  </p>
                )}

                {canManage && unlinkedCandidates.length > 0 && (
                  <select
                    value=""
                    disabled={assigningRouteId === r.id}
                    onChange={(e) => handleAssignStudent(r, e.target.value)}
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-200"
                  >
                    <option value="">
                      {assigningRouteId === r.id ? 'Assigning student...' : '+ Assign student to this route...'}
                    </option>
                    {unlinkedCandidates.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.fullName} · {st.className} Sec {st.sectionName}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Add Bus Modal */}
      {vehicleModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveVehicle}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">Register School Bus</h3>
              <button type="button" onClick={() => setVehicleModal(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="space-y-3">
              <input
                required
                placeholder="Bus Number (e.g. KA-17-F-4210)"
                value={busNumber}
                onChange={(e) => setBusNumber(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm font-mono"
              />
              <input
                required
                placeholder="Registration Number"
                value={registrationNo}
                onChange={(e) => setRegistrationNo(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm font-mono"
              />
              <input
                required
                placeholder="Driver Full Name"
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm"
              />
              <input
                required
                placeholder="Driver Phone (+91 ...)"
                value={driverPhone}
                onChange={(e) => setDriverPhone(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm"
              />
              <input
                type="number"
                min={10}
                max={80}
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm font-mono"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setVehicleModal(false)} className="px-4 py-2 rounded-xl border border-white/10 text-xs font-semibold">Cancel</button>
              <button type="submit" disabled={busy} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold">Save Bus</button>
            </div>
          </form>
        </div>
      )}

      {/* Add Route Modal */}
      {routeModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveRoute}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">Add Transport Route</h3>
              <button type="button" onClick={() => setRouteModal(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="space-y-3">
              <input
                required
                placeholder="Route Name"
                value={routeName}
                onChange={(e) => setRouteName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm"
              />
              <select
                value={activeVehicleId}
                onChange={(e) => setVehicleId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0f1322] text-sm"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.busNumber} ({v.driverName})
                  </option>
                ))}
              </select>
              <input
                required
                placeholder="Comma-separated stops"
                value={stopsInput}
                onChange={(e) => setStopsInput(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  value={morningPickupTime}
                  onChange={(e) => setMorningPickupTime(e.target.value)}
                  placeholder="08:05"
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm font-mono"
                />
                <input
                  value={eveningDropTime}
                  onChange={(e) => setEveningDropTime(e.target.value)}
                  placeholder="16:40"
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm font-mono"
                />
                <input
                  type="number"
                  value={monthlyFee}
                  onChange={(e) => setMonthlyFee(e.target.value)}
                  placeholder="450"
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm font-mono"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRouteModal(false)} className="px-4 py-2 rounded-xl border border-white/10 text-xs font-semibold">Cancel</button>
              <button type="submit" disabled={busy} className="px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold">Save Route</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
