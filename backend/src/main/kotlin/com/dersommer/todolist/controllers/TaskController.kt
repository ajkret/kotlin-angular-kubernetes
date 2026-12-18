package com.dersommer.todolist.controllers

import com.dersommer.todolist.services.TodoService
import com.dersommer.todolist.types.TaskData
import org.springframework.http.HttpStatus
import org.springframework.validation.annotation.Validated
import org.springframework.web.bind.annotation.*
import java.util.stream.Collectors


data class TaskCompletionRequest(val completed: Boolean)

@RestController
@RequestMapping("/todo")
class TaskController(val service: TodoService) {

    @GetMapping
    fun listAllUserTasks(
        @RequestParam("username") username: String,
        @RequestParam("completed") includeCompleted: Boolean = false
    ): List<TaskData> {
        return service.retrieveTasks(username, includeCompleted)
            .stream()
            .map { item -> TaskData(item.id, item.task, item.dueTo, item.completed, item.user?.id ?: 0) }
            .collect(Collectors.toList())
    }

    @PostMapping
    fun createTask(@RequestBody @Validated task: TaskData): Int {
        return service.newTask(task)
    }

    @PatchMapping("/{id}")
    fun updateTaskCompletion(
        @PathVariable("id") id: Int,
        @RequestBody request: TaskCompletionRequest,
        @RequestHeader("X-User", required = false) authenticatedUser: String?
    ): TaskData {
        val updated = service.updateTaskCompletion(id, request.completed, authenticatedUser)
        return TaskData(updated.id, updated.task, updated.dueTo, updated.completed, updated.user?.id ?: 0)
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    fun deleteTask(
        @PathVariable("id") id: Int,
        @RequestHeader("X-User", required = false) authenticatedUser: String?
    ) {
        service.deleteTask(id, authenticatedUser)
    }
}