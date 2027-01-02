// Steps per role. `route` is opened before the step; `target` matches a data-tour attribute.
// A step whose target is not visible (for example, the menu on a phone) is shown in the centre of the screen.
export const tourSteps = {
  Student: [
    { title: 'Welcome to MobilityUM', body: 'This short tour shows you how to prepare your documents, apply to a program and complete your pre-departure requirements.' },
    { route: '/student/profile', target: 'student-information', title: 'Complete your profile', body: 'Select Edit profile to add your matric number, faculty and academic advisor’s email address. Your advisor reviews long-term applications.' },
    { route: '/student/profile', target: 'passport', title: 'Upload your passport', body: 'The file is checked to confirm it is a passport, and its details are read for you. Review every field and save before applying.' },
    { route: '/student/programs', target: 'programs', title: 'Find a program and apply', body: 'Search by name, country or duration, then select Apply. Programs you have applied to are marked as Applied.' },
    { route: '/student/applications', target: 'nav-/student/applications', title: 'Track your applications', body: 'Follow each approval stage here. Once approved, open the post-approval hub to upload your pre-departure documents, submit claims and check in daily.' },
    { target: 'replay', title: 'Need a reminder?', body: 'Select Guided tour at any time to see these steps again.' },
  ],
  AcademicAdvisor: [
    { title: 'Welcome to MobilityUM', body: 'This short tour shows you how to supervise students and review their mobility applications.' },
    { route: '/advisor', target: 'advisor-summary', title: 'See what needs attention', body: 'These figures show your students, new supervision requests and applications awaiting your review.' },
    { target: 'advisor-tabs', title: 'Supervise and review', body: 'Accept students under My students. Under Applications to review, check each student’s documents before approving or rejecting.' },
    { target: 'replay', title: 'Need a reminder?', body: 'Select Guided tour at any time to see these steps again.' },
  ],
  TdhepAdmin: [
    { title: 'Welcome to MobilityUM', body: 'This short tour introduces the tools for managing mobility programs and applications.' },
    { target: 'nav-/admin/analytics', title: 'Analytics', body: 'See application figures, overdue reviews and destinations. Staff and partner accounts are also created here.' },
    { target: 'nav-/admin/applications', title: 'Applications', body: 'Review applications awaiting TDHEP approval and view the details read from each student’s documents.' },
    { target: 'nav-/admin/programs', title: 'Programs', body: 'Create programs, set deadlines and publish the schedule used for student check-ins.' },
    { target: 'nav-/admin/post-approval', title: 'Post-approval', body: 'Monitor pre-departure checklists and review honorarium claims for each cohort.' },
    { target: 'nav-/admin/tracking-reports', title: 'Tracking and reports', body: 'View student check-ins on the map and open the final group report.' },
    { target: 'replay', title: 'Need a reminder?', body: 'Select Guided tour at any time to see these steps again.' },
  ],
  MobilityUniversity: [
    { title: 'Welcome to MobilityUM', body: 'This short tour shows you how to view the students accepted to your mobility programs.' },
    { route: '/mobility', target: 'partner-program', title: 'Select a program', body: 'Choose a program to see its accepted students and remaining places. You can then search the list or export it to Excel.' },
    { target: 'replay', title: 'Need a reminder?', body: 'Select Guided tour at any time to see these steps again.' },
  ],
}
