# JAVA修饰符

## 一、Java 修饰符的完整分类

### ① 访问修饰符（4 种，控制"谁能看见"）

| 修饰符      | 可见范围                                                     |
| ----------- | ------------------------------------------------------------ |
| `public`    | 任何地方                                                     |
| `protected` | 同包 + 子类                                                  |
| `private`   | 仅本类内部                                                   |
| （不写）    | **包级私有（default）**，仅同包可见——注意它不是关键字 `default` |

### ② 非访问修饰符（控制"行为特性"）

| 修饰符                  | 作用                                                 | 典型位置                         |
| ----------------------- | ---------------------------------------------------- | -------------------------------- |
| `final`                 | 不可变：类不可继承 / 方法不可重写 / 变量只能赋值一次 | 类、方法、变量                   |
| `static`                | 属于类而不是实例                                     | 类（内部类）、方法、变量、代码块 |
| `abstract`              | 抽象：没有实现，必须被继承/实现                      | 类、方法                         |
| `synchronized`          | 加锁，同一时刻只允许一个线程进入                     | 方法、代码块                     |
| `volatile`              | 保证多线程内存可见性，禁止指令重排                   | **只能修饰变量**                 |
| `transient`             | 序列化时跳过该字段                                   | **只能修饰变量**                 |
| `native`                | 方法由 C/C++ 实现（JNI）                             | 方法                             |
| `strictfp`              | 严格浮点运算（Java 17 后基本无用了）                 | 类、方法                         |
| `sealed` / `non-sealed` | 密封类：限定哪些类可以继承它（Java 17+）             | 类                               |
| `default`               | 接口中的默认方法实现（Java 8+）                      | 接口方法                         |

## 二、适用位置一览表（很重要）

| 修饰符                             | 类                          | 方法        | 变量 | 构造器 |
| ---------------------------------- | --------------------------- | ----------- | ---- | ------ |
| `public` / `protected` / `private` | ✅（顶层类只能 public/默认） | ✅           | ✅    | ✅      |
| `final`                            | ✅                           | ✅           | ✅    | —      |
| `static`                           | ✅（仅内部类）               | ✅           | ✅    | —      |
| `abstract`                         | ✅                           | ✅           | ❌    | —      |
| `synchronized`                     | ❌                           | ✅           | ❌    | —      |
| `volatile`                         | ❌                           | ❌           | ✅    | —      |
| `transient`                        | ❌                           | ❌           | ✅    | —      |
| `native`                           | ❌                           | ✅           | ❌    | —      |
| `sealed`                           | ✅                           | ❌           | ❌    | —      |
| `default`                          | ❌                           | ✅（仅接口） | ❌    | —      |



## 四、为什么 Spring 项目都这么写（`private final` + 构造器注入）

这是**官方推荐的依赖注入写法**，好处：

| 好处     | 说明                                                         |
| -------- | ------------------------------------------------------------ |
| 不可变   | Bean 创建后依赖不能被悄悄替换，线程安全                      |
| 不会 NPE | 构造器注入保证对象创建时依赖一定有值                         |
| 便于测试 | 测试时可以直接 `new RedisController(mockTemplate)`           |
| IDE 友好 | 字段有 `final` 且构造器赋值，可以省略 `@Autowired`（Spring 4.3+ 单构造器自动注入） |

对比不推荐的老写法：

```
@Autowired
private StringRedisTemplate redisTemplate;   // ⚠️ 字段注入：可为 null、不能 final、测试难
```

## 五、常见组合（背下来）

| 组合                   | 含义       | 例子                                     |
| ---------------------- | ---------- | ---------------------------------------- |
| `public static final`  | 全局常量   | `public static final int MAX = 100;`     |
| `private static final` | 类内常量   | `private static final Logger log = ...;` |
| `private final`        | 注入的依赖 | 你这一行                                 |
| `public abstract`      | 抽象方法   | 接口/抽象类                              |

**修饰符顺序惯例**（编译不强制，但代码规范要求）：

```
public static final   // ✅ 惯例
static public final   // ⚠️ 能编译，但不规范
```

## 六、两个经典报错

### ① `final` 变量没赋值

```
private final String name;
// 编译错误：variable name might not have been initialized
```

必须在**声明时**或**每个构造器里**赋值。

### ② 修饰符冲突

```
public final abstract class A {}        // ❌ final 和 abstract 矛盾
public abstract static void f();        // ❌ static 方法不能抽象
public abstract private void g();       // ❌ private 方法不能抽象（子类无法重写）
```

## 七、补充：`@Override`、`@Autowired` 不是修饰符

它们是**注解（Annotation）**，本质是"元数据"，不是语言层面的修饰符。区别：

- 修饰符影响语义（访问权限、可变性），由编译器强制执行
- 注解只是"贴标签"，由框架或编译器插件读取后决定行为

------

**一句话：`private final` 是"访问控制（private）+ 不可变（final）"两个修饰符的组合；Java 修饰符分访问修饰符 4 种、非访问修饰符 10 种左右，记住 `public/protected/private/final/static/abstract/synchronized/volatile/transient` 这 9 个就够日常用了。**