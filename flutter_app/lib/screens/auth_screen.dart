import 'package:flutter/material.dart';
import '../data/firestore_repo.dart';
import '../data/push_service.dart';
import '../data/repository.dart';
import 'admin_screen.dart';
import 'faculty_shell.dart';
import 'staff_setup_screen.dart';
import 'student_shell.dart';
import 'widgets.dart';

class AuthScreen extends StatefulWidget {
  const AuthScreen({super.key, required this.role, this.preferGoogleCloud = false});
  final String role; // student | faculty | admin
  final bool preferGoogleCloud;

  @override
  State<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends State<AuthScreen> {
  final _form = GlobalKey<FormState>();
  final name = TextEditingController(), idNo = TextEditingController(), mobile = TextEditingController();
  final email = TextEditingController(), advisorCtrl = TextEditingController();
  final deptCtrl = TextEditingController(), hodCtrl = TextEditingController();
  final pass = TextEditingController(), pass2 = TextEditingController();

  late String selectedRole = widget.role;
  bool register = false, forgot = false, busy = false;
  bool showPassword = false, showConfirm = false;
  late bool cloudVerifyMode = widget.preferGoogleCloud || Repo.i is FirestoreRepo;
  List<Rec> colleges = [], depts = [];
  int? collegeId, deptId;

  bool get canRegister => selectedRole != 'admin';
  String get idLabel => selectedRole == 'student' ? 'Register Number' : 'Staff ID';

  @override
  void initState() {
    super.initState();
    if (canRegister) _loadColleges();
  }

  @override
  void dispose() {
    for (final c in [name, idNo, mobile, email, advisorCtrl, deptCtrl, hodCtrl, pass, pass2]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _loadColleges() async {
    colleges = await Repo.i.colleges();
    if (colleges.length == 1) {
      collegeId = colleges.first['id'] as int;
      depts = await Repo.i.departments(collegeId!);
    }
    if (mounted) setState(() {});
  }

  void _selectRole(String role) {
    setState(() {
      selectedRole = role;
      register = false;
      forgot = false;
      cloudVerifyMode = Repo.i is FirestoreRepo;
    });
    if (role != 'admin' && colleges.isEmpty) _loadColleges();
  }

  Future<void> _submitCloudFlow() async {
    setState(() => busy = true);
    try {
      if (selectedRole == 'faculty') {
        final s = await Repo.i.signInStaffWithEmail(
          email.text.trim(),
          pass.text,
          createAccount: register,
          name: name.text.trim(),
          staffId: idNo.text.trim(),
        );
        if (!mounted) return;
        if (s == null) {
          snack(context, 'Invalid staff email or password.');
          return;
        }
        if (!s.setupComplete) {
          Navigator.pushAndRemoveUntil(context, MaterialPageRoute(builder: (_) => StaffSetupScreen(session: s)), (r) => false);
        } else {
          _enter(s);
        }
        return;
      }

      final s = await Repo.i.signInStudentWithEmailAndVerify(
        email: email.text.trim(),
        password: pass.text,
        registerNumber: idNo.text.trim(),
        advisorName: advisorCtrl.text.trim(),
        department: deptCtrl.text.trim(),
        hodName: hodCtrl.text.trim(),
        createAccount: register,
      );
      if (!mounted) return;
      _enter(s);
    } catch (e) {
      if (mounted) snack(context, '$e');
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    if (cloudVerifyMode && selectedRole != 'admin') {
      await _submitCloudFlow();
      return;
    }
    setState(() => busy = true);
    try {
      if (!register && !forgot) {
        final s = await Repo.i.login(mobile.text, pass.text, selectedRole);
        if (!mounted) return;
        if (s == null) {
          snack(context, 'Invalid mobile number or password.');
        } else {
          await PushNotificationService.registerForSession(s);
          if (!mounted) return;
          if (s.role == 'faculty' && !s.setupComplete) {
            Navigator.pushAndRemoveUntil(context, MaterialPageRoute(builder: (_) => StaffSetupScreen(session: s)), (r) => false);
          } else {
            _enter(s);
          }
        }
        return;
      }

      final ok = await verifyOtpDialog(context, mobile.text.trim());
      if (!mounted) return;
      if (!ok) {
        snack(context, 'OTP verification failed.');
        return;
      }
      if (forgot) {
        final err = await Repo.i.resetPasswordWithOtp(mobile.text, pass.text);
        if (!mounted) return;
        snack(context, err ?? 'Password reset. Please log in.');
        if (err == null) setState(() { forgot = false; pass.clear(); pass2.clear(); });
        return;
      }

      final err = selectedRole == 'student'
          ? await Repo.i.registerStudent(name: name.text, regNo: idNo.text, collegeId: collegeId!, departmentId: deptId!, mobile: mobile.text, password: pass.text)
          : await Repo.i.registerFaculty(name: name.text, staffId: idNo.text, collegeId: collegeId!, departmentId: deptId!, mobile: mobile.text, password: pass.text);
      if (!mounted) return;
      if (err != null) {
        snack(context, err);
      } else {
        snack(context, 'Registered successfully. Please log in.');
        setState(() { register = false; pass.clear(); pass2.clear(); });
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  void _enter(Session s) {
    final Widget home = switch (s.role) {
      'student' => StudentShell(session: s),
      'faculty' => FacultyShell(session: s),
      _ => AdminScreen(session: s),
    };
    Navigator.pushAndRemoveUntil(context, MaterialPageRoute(builder: (_) => home), (r) => false);
  }

  String? _req(String? v) => (v == null || v.trim().isEmpty) ? 'Required' : null;

  Widget _txt(TextEditingController ctrl, String label, IconData icon, {String? Function(String?)? val}) => Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: TextFormField(
          controller: ctrl,
          style: const TextStyle(color: Colors.white),
          decoration: darkGlassInput(label, icon),
          validator: val ?? _req,
        ),
      );

  @override
  Widget build(BuildContext context) {
    final heading = forgot ? 'Reset Password' : (register ? 'Create Account' : 'Welcome Back 👋');
    final btnText = cloudVerifyMode && selectedRole != 'admin'
        ? (selectedRole == 'student' ? 'Verify Advisor, Dept & HOD' : (register ? 'Create Staff Account' : 'Sign In & Continue'))
        : (forgot ? 'Verify OTP & Reset' : (register ? 'Verify OTP & Register' : 'Login'));

    return Scaffold(
      extendBodyBehindAppBar: true,
      appBar: AppBar(
        backgroundColor: Colors.transparent,
        elevation: 0,
        leading: IconButton(
          icon: const Icon(Icons.arrow_back_rounded, color: Colors.white),
          onPressed: () => Navigator.pop(context),
        ),
      ),
      body: CosmicGlassBackground(
        child: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(20),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 440),
                child: FrostedGlassCard(
                  child: Form(
                    key: _form,
                    child: Column(mainAxisSize: MainAxisSize.min, children: [
                      Container(
                        width: 64,
                        height: 64,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          gradient: BrandColors.cosmicBtnGradient,
                          boxShadow: [BoxShadow(color: BrandColors.cosmicPurple.withValues(alpha: 0.55), blurRadius: 20)],
                        ),
                        child: const Icon(Icons.school_rounded, color: Colors.white, size: 32),
                      ),
                      const SizedBox(height: 12),
                      const Text('SMART BYTE', style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800, letterSpacing: 2.2, color: Colors.white70)),
                      const SizedBox(height: 12),
                      Text(heading, style: const TextStyle(fontSize: 25, fontWeight: FontWeight.bold, color: Colors.white)),
                      const SizedBox(height: 4),
                      Text(
                        register ? 'Enter the details requested by your college' : 'Sign in to continue to your college portal',
                        textAlign: TextAlign.center,
                        style: TextStyle(fontSize: 13, color: Colors.white.withValues(alpha: 0.72)),
                      ),
                      const SizedBox(height: 18),
                      RoleSegmentedBar(selected: selectedRole, disabled: busy, onChanged: _selectRole),
                      const SizedBox(height: 14),
                      if (selectedRole != 'admin') ...[
                        SegmentedButton<bool>(
                          style: SegmentedButton.styleFrom(
                            foregroundColor: Colors.white70,
                            selectedForegroundColor: Colors.white,
                            selectedBackgroundColor: BrandColors.cosmicPurple.withValues(alpha: 0.65),
                            side: BorderSide(color: Colors.white.withValues(alpha: 0.22)),
                          ),
                          segments: [
                            ButtonSegment(value: true, label: Text(selectedRole == 'student' ? '3-Field Verify' : 'Staff Setup')),
                            const ButtonSegment(value: false, label: Text('Mobile / OTP')),
                          ],
                          selected: {cloudVerifyMode},
                          onSelectionChanged: (v) => setState(() => cloudVerifyMode = v.first),
                        ),
                        const SizedBox(height: 14),
                      ],
                      if (cloudVerifyMode && selectedRole != 'admin') ...[
                        if (selectedRole == 'faculty' && register) ...[
                          _txt(name, 'Faculty Name', Icons.person_outline_rounded),
                          _txt(idNo, 'Staff ID', Icons.badge_outlined),
                        ],
                        _txt(
                          email,
                          'Email Address',
                          Icons.mail_outline_rounded,
                          val: (v) => (v != null && v.contains('@')) ? null : 'Enter a valid email',
                        ),
                        if (selectedRole == 'student') ...[
                          _txt(idNo, 'Register Number', Icons.badge_outlined),
                          _txt(advisorCtrl, 'Class Advisor Name', Icons.supervisor_account_outlined),
                          _txt(deptCtrl, 'Department Name', Icons.school_outlined),
                          _txt(hodCtrl, 'HOD Name', Icons.verified_user_outlined),
                        ],
                      ] else ...[
                        if (register) ...[
                          _txt(name, '${selectedRole == 'student' ? 'Student' : 'Faculty'} Name', Icons.person_outline_rounded),
                          _txt(idNo, idLabel, Icons.badge_outlined),
                          DropdownButtonFormField<int>(
                            initialValue: collegeId,
                            dropdownColor: const Color(0xFF151C3D),
                            style: const TextStyle(color: Colors.white),
                            decoration: darkGlassInput('College Name', Icons.account_balance_outlined),
                            items: [for (final c in colleges) DropdownMenuItem(value: c['id'] as int, child: Text('${c['name']}'))],
                            validator: (v) => v == null ? 'Required' : null,
                            onChanged: (v) async {
                              collegeId = v;
                              deptId = null;
                              depts = v == null ? [] : await Repo.i.departments(v);
                              if (mounted) setState(() {});
                            },
                          ),
                          const SizedBox(height: 12),
                          DropdownButtonFormField<int>(
                            initialValue: deptId,
                            dropdownColor: const Color(0xFF151C3D),
                            style: const TextStyle(color: Colors.white),
                            decoration: darkGlassInput('Department', Icons.apartment_outlined),
                            items: [for (final d in depts) DropdownMenuItem(value: d['id'] as int, child: Text('${d['name']}'))],
                            validator: (v) => v == null ? 'Required' : null,
                            onChanged: (v) => setState(() => deptId = v),
                          ),
                          const SizedBox(height: 12),
                        ],
                        Padding(
                          padding: const EdgeInsets.only(bottom: 12),
                          child: TextFormField(
                            controller: mobile,
                            keyboardType: TextInputType.phone,
                            style: const TextStyle(color: Colors.white),
                            decoration: darkGlassInput(
                              (register || forgot || selectedRole == 'admin') ? 'Mobile Number' : '$idLabel / Mobile',
                              Icons.phone_outlined,
                            ),
                            validator: (v) {
                              final t = (v ?? '').trim();
                              if (register || forgot) {
                                return RegExp(r'^\d{10}$').hasMatch(t) ? null : 'Enter a 10-digit mobile number';
                              }
                              return t.isEmpty ? 'Enter a 10-digit mobile number' : null;
                            },
                          ),
                        ),
                      ],
                      TextFormField(
                        controller: pass,
                        obscureText: !showPassword,
                        style: const TextStyle(color: Colors.white),
                        decoration: darkGlassInput(
                          forgot ? 'New Password' : 'Password',
                          Icons.lock_outline_rounded,
                          suffix: IconButton(
                            onPressed: () => setState(() => showPassword = !showPassword),
                            icon: Icon(showPassword ? Icons.visibility_off : Icons.visibility, color: Colors.white70),
                          ),
                        ),
                        validator: (v) => (v == null || v.length < (register || forgot ? 6 : 1))
                            ? (register || forgot ? 'At least 6 characters' : 'Required')
                            : null,
                      ),
                      if ((register || forgot) && !cloudVerifyMode) ...[
                        const SizedBox(height: 12),
                        TextFormField(
                          controller: pass2,
                          obscureText: !showConfirm,
                          style: const TextStyle(color: Colors.white),
                          decoration: darkGlassInput(
                            'Confirm Password',
                            Icons.verified_user_outlined,
                            suffix: IconButton(
                              onPressed: () => setState(() => showConfirm = !showConfirm),
                              icon: Icon(showConfirm ? Icons.visibility_off : Icons.visibility, color: Colors.white70),
                            ),
                          ),
                          validator: (v) => v == pass.text ? null : 'Passwords do not match',
                        ),
                      ],
                      if (!register && !forgot && !cloudVerifyMode) ...[
                        Align(
                          alignment: Alignment.centerRight,
                          child: TextButton(
                            onPressed: busy ? null : () => setState(() => forgot = true),
                            child: const Text('Forgot Password?', style: TextStyle(color: Colors.white70, fontSize: 13)),
                          ),
                        ),
                      ] else
                        const SizedBox(height: 14),
                      CosmicGradientButton(label: btnText, busy: busy, onTap: _submit),
                      const SizedBox(height: 10),
                      if (canRegister && !forgot)
                        TextButton(
                          onPressed: busy ? null : () => setState(() => register = !register),
                          child: Text(
                            register ? 'Already registered? Login' : 'New here? Register',
                            style: const TextStyle(color: Color(0xFF93C5FD), fontWeight: FontWeight.w600),
                          ),
                        ),
                      if (forgot)
                        TextButton(
                          onPressed: busy ? null : () => setState(() => forgot = false),
                          child: const Text('Back to Login', style: TextStyle(color: Colors.white70)),
                        ),
                      const SizedBox(height: 8),
                      Text('SMART BYTE • Empowering Education', style: TextStyle(color: Colors.white.withValues(alpha: 0.50), fontSize: 11.5)),
                    ]),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
