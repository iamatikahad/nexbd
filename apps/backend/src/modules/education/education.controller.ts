import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/current-user.decorator';
import { Public } from '../../common/decorators';
import { EducationService } from './education.service';

@ApiTags('education')
@ApiBearerAuth()
@Controller()
export class EducationController {
  constructor(private readonly edu: EducationService) {}

  @Public() @Get('edu/courses')
  courses(@Query('category') category?: string, @Query('search') search?: string,
          @Query('mine') mine?: string, @Query('enrolled') enrolled?: string,
          @CurrentUser() me?: AuthUser) {
    return this.edu.listCourses({ category, search, mine: mine === '1', enrolled: enrolled === '1' }, me);
  }
  @Public() @Get('edu/courses/:id')
  course(@Param('id', ParseIntPipe) id: number, @CurrentUser() me?: AuthUser) {
    return this.edu.getCourse(id, me);
  }
  @Post('edu/courses') createCourse(@CurrentUser() me: AuthUser, @Body() dto: any) { return this.edu.createCourse(me, dto); }
  @Put('edu/courses/:id') updateCourse(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: any) {
    return this.edu.updateCourse(me, id, dto);
  }
  @Get('edu/courses/:id/lessons') lessons(@Param('id', ParseIntPipe) id: number) { return this.edu.listLessons(id); }
  @Post('edu/courses/:id/lessons') addLesson(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: any) {
    return this.edu.addLesson(me, id, dto);
  }
  @Delete('edu/lessons/:id') deleteLesson(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.edu.deleteLesson(me, id); }

  @Post('edu/courses/:id/enroll') enroll(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.edu.enroll(me, id); }
  @Get('edu/learning') myLearning(@CurrentUser() me: AuthUser) { return this.edu.myLearning(me); }
  @Put('edu/enrollments/:id/progress') progress(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body('progressPct') p: number) {
    return this.edu.updateProgress(me, id, Number(p));
  }
  @Get('edu/certificates') myCertificates(@CurrentUser() me: AuthUser) { return this.edu.myCertificates(me); }

  @Public() @Get('edu/quizzes') quizzes(@Query('courseId') courseId?: string) { return this.edu.listQuizzes(courseId ? +courseId : undefined); }
  @Public() @Get('edu/quizzes/:id') quiz(@Param('id', ParseIntPipe) id: number, @CurrentUser() me?: AuthUser) { return this.edu.getQuiz(id, me); }
  @Post('edu/quizzes') createQuiz(@CurrentUser() me: AuthUser, @Body() dto: any) { return this.edu.createQuiz(me, dto); }
  @Post('edu/quizzes/:id/attempts') attempt(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body('answers') answers: number[]) {
    return this.edu.submitAttempt(me, id, answers ?? []);
  }
  @Get('edu/attempts') myAttempts(@CurrentUser() me: AuthUser, @Query('quizId') quizId?: string) { return this.edu.myAttempts(me, quizId ? +quizId : undefined); }
}
