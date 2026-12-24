enum ChatbyetRoute {
  login,
  dashboard,
  hostel,
  digitalId,
  alumni,
  timetable,
}

class AppRouter {
  static String titleFor(ChatbyetRoute route) {
    switch (route) {
      case ChatbyetRoute.login:
        return 'Sign In';
      case ChatbyetRoute.dashboard:
        return 'Dashboard Overview';
      case ChatbyetRoute.hostel:
        return 'Hostel / Day Scholar';
      case ChatbyetRoute.digitalId:
        return 'Digital ID Card';
      case ChatbyetRoute.alumni:
        return 'Alumni Meet';
      case ChatbyetRoute.timetable:
        return 'Smart Timetable';
    }
  }
}
